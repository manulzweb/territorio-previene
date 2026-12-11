/**
 * Cliente de inferencia local QVAC (Tether). Habla el protocolo OpenAI `chat/completions`, pero SOLO contra un
 * servidor que controla el equipo (QVAC Fabric en una máquina propia o el servidor del evento). Las reglas del
 * reto prohíben APIs de inferencia en la nube: la configuración rechaza esos hosts y no existe ruta de respaldo.
 */

export interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ChatTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatResult {
  content: string;
  toolCalls: ChatToolCall[];
  model: string;
}

export interface QvacClient {
  readonly configured: boolean;
  readonly model: string;
  chat(messages: ChatMessage[], opts?: { tools?: ChatTool[]; maxTokens?: number; temperature?: number }): Promise<ChatResult>;
}

export class QvacNotConfiguredError extends Error {}
export class QvacUnavailableError extends Error {}

export interface QvacConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

/** Hosts de inferencia en la nube que el reto descalifica. */
const FORBIDDEN_HOST = /(^|\.)(openai\.com|anthropic\.com|openrouter\.ai|azure\.com|googleapis\.com|cohere\.(ai|com)|mistral\.ai|groq\.com|together\.(ai|xyz)|perplexity\.ai|deepseek\.com|x\.ai)$/i;

export function qvacConfigFromEnv(env: NodeJS.ProcessEnv = process.env): QvacConfig | null {
  const baseUrl = env.QVAC_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = env.QVAC_API_KEY?.trim();
  if (!baseUrl || !apiKey) return null;
  let host: string;
  try {
    host = new URL(baseUrl).hostname;
  } catch {
    throw new Error("QVAC_BASE_URL no es una URL válida.");
  }
  if (FORBIDDEN_HOST.test(host)) {
    throw new Error(`QVAC_BASE_URL apunta a un proveedor de inferencia en la nube (${host}); el reto exige inferencia local con QVAC.`);
  }
  return { baseUrl, apiKey, model: env.QVAC_MODEL?.trim() || "qwen4-mtp", timeoutMs: Number(env.QVAC_TIMEOUT_MS) || 90_000 };
}

/** Quita los bloques de razonamiento que algunos modelos Qwen devuelven dentro del contenido. */
export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

export class HttpQvacClient implements QvacClient {
  constructor(private readonly cfg: QvacConfig | null, private readonly fetchImpl: typeof fetch = fetch) {}

  get configured(): boolean {
    return this.cfg !== null;
  }
  get model(): string {
    return this.cfg?.model ?? "";
  }

  async chat(messages: ChatMessage[], opts: { tools?: ChatTool[]; maxTokens?: number; temperature?: number } = {}): Promise<ChatResult> {
    if (!this.cfg) throw new QvacNotConfiguredError("QVAC no está configurado.");
    const body: Record<string, unknown> = {
      model: this.cfg.model,
      messages,
      max_tokens: opts.maxTokens ?? 700,
      temperature: opts.temperature ?? 0.2,
    };
    if (opts.tools?.length) {
      body.tools = opts.tools;
      body.tool_choice = "auto";
    }
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.cfg.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
    } catch (err) {
      throw new QvacUnavailableError(`No se pudo contactar al servidor QVAC: ${(err as Error).message}`);
    }
    if (!res.ok) throw new QvacUnavailableError(`El servidor QVAC respondió ${res.status}.`);
    const json = (await res.json().catch(() => null)) as {
      model?: string;
      choices?: { message?: { content?: string | null; tool_calls?: ChatToolCall[] } }[];
    } | null;
    const message = json?.choices?.[0]?.message;
    if (!message) throw new QvacUnavailableError("Respuesta inválida del servidor QVAC.");
    return { content: stripThinking(message.content ?? ""), toolCalls: message.tool_calls ?? [], model: json?.model ?? this.cfg.model };
  }
}
