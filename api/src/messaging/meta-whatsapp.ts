import { ProviderError } from "./provider-error.js";

export interface MetaWhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  apiVersion: string;
  templateName?: string;
  templateLanguage: string;
  allowedRecipients?: string[];
}

export function metaWhatsAppConfigFromEnv(env: NodeJS.ProcessEnv): MetaWhatsAppConfig | null {
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!accessToken || !phoneNumberId) return null;
  const list = (env.WHATSAPP_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    accessToken, phoneNumberId,
    apiVersion: env.WHATSAPP_API_VERSION?.trim() || "v21.0",
    templateName: env.WHATSAPP_TEMPLATE_NAME?.trim() || undefined,
    templateLanguage: env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "es",
    allowedRecipients: list.length ? list : undefined,
  };
}

/** Minimal Meta WhatsApp Cloud API client. It uses fetch so tests can inject a fake transport. */
export class MetaWhatsAppClient {
  constructor(readonly config: MetaWhatsAppConfig, private readonly fetchImpl: typeof fetch = fetch) {}

  get canSend() { return Boolean(this.config.templateName); }

  async sendMessage(to: string, body: string, variables?: Record<string, string>): Promise<string> {
    if (this.config.allowedRecipients && !this.config.allowedRecipients.includes(to)) {
      throw new ProviderError("recipient_not_allowed", false);
    }
    if (!this.config.templateName) throw new ProviderError("whatsapp_template_not_configured", false);
    const components = variables ? [{ type: "body", parameters: Object.keys(variables).sort().map((key) => ({ type: "text", text: variables[key] })) }] : [];
    const payload = {
      messaging_product: "whatsapp", to, type: "template",
      template: { name: this.config.templateName, language: { code: this.config.templateLanguage }, components },
    };
    let response: Response;
    try {
      response = await this.fetchImpl(`https://graph.facebook.com/${this.config.apiVersion}/${this.config.phoneNumberId}/messages`, {
        method: "POST", headers: { Authorization: `Bearer ${this.config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderError("whatsapp_unreachable", true);
    }
    const result = (await response.json().catch(() => ({}))) as { messages?: Array<{ id?: string }> };
    if (!response.ok) throw new ProviderError(`whatsapp_http_${response.status}`, response.status === 429 || response.status >= 500);
    const id = result.messages?.[0]?.id;
    if (!id) throw new ProviderError("whatsapp_bad_response", true);
    return id;
  }
}
