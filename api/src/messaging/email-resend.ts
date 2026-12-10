import { ProviderError } from "./provider-error.js";

export interface ResendConfig {
  apiKey: string;
  /** Verified sender, e.g. `PrevIA <avisos@mail.tudominio.co>`. The domain needs SPF + DKIM records in Resend. */
  from: string;
  replyTo?: string;
  allowedRecipients?: string[];
}

export function resendConfigFromEnv(env: NodeJS.ProcessEnv): ResendConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return null;
  const list = (env.EMAIL_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return { apiKey, from, replyTo: env.EMAIL_REPLY_TO?.trim() || undefined, allowedRecipients: list.length ? list : undefined };
}

/** Sends the PrevIA HTML email through Resend's HTTP API (fetch only, no SDK). */
export class ResendEmailSender {
  constructor(private readonly config: ResendConfig, private readonly fetchImpl: typeof fetch = fetch) {}

  async send(input: { to: string; subject: string; text: string; html: string | null; idempotencyKey: string }): Promise<string> {
    const list = this.config.allowedRecipients;
    if (list && !list.includes(input.to.toLowerCase())) throw new ProviderError("recipient_not_allowed", false);
    let response: Response;
    try {
      response = await this.fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json",
          "Idempotency-Key": input.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.config.from, to: [input.to], subject: input.subject, text: input.text,
          ...(input.html ? { html: input.html } : {}), ...(this.config.replyTo ? { reply_to: this.config.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderError("email_unreachable", true);
    }
    const body = (await response.json().catch(() => ({}))) as { id?: string };
    if (!response.ok) throw new ProviderError(`email_http_${response.status}`, response.status === 429 || response.status >= 500);
    if (!body.id) throw new ProviderError("email_bad_response", true);
    return body.id;
  }
}
