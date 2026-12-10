import { ProviderError } from "./provider-error.js";

export interface BrevoSmsConfig { apiKey: string; sender: string; allowedRecipients?: string[] }
export interface BrevoWhatsAppConfig { apiKey: string; sender: string; templateId: number; templateLanguage?: string; allowedRecipients?: string[] }

export function brevoSmsConfigFromEnv(env: NodeJS.ProcessEnv): BrevoSmsConfig | null {
  const apiKey = env.BREVO_API_KEY?.trim();
  const sender = env.BREVO_SMS_SENDER?.trim();
  if (!apiKey || !sender) return null;
  const list = (env.BREVO_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return { apiKey, sender, allowedRecipients: list.length ? list : undefined };
}

export class BrevoSmsClient {
  constructor(readonly config: BrevoSmsConfig, private readonly fetchImpl: typeof fetch = fetch) {}
  get canSend() { return true; }
  async sendSms(to: string, content: string): Promise<string> {
    if (this.config.allowedRecipients && !this.config.allowedRecipients.includes(to)) throw new ProviderError("recipient_not_allowed", false);
    let response: Response;
    try {
      response = await this.fetchImpl("https://api.brevo.com/v3/transactionalSMS/sms", {
        method: "POST", headers: { "api-key": this.config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ sender: this.config.sender, recipient: to, content, type: "transactional" }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch { throw new ProviderError("sms_unreachable", true); }
    const body = (await response.json().catch(() => ({}))) as { messageId?: string | number };
    if (!response.ok) throw new ProviderError(`sms_http_${response.status}`, response.status === 429 || response.status >= 500);
    if (body.messageId === undefined) throw new ProviderError("sms_bad_response", true);
    return String(body.messageId);
  }
}

export function brevoWhatsAppConfigFromEnv(env: NodeJS.ProcessEnv): BrevoWhatsAppConfig | null {
  const apiKey = env.BREVO_API_KEY?.trim();
  const sender = env.BREVO_WHATSAPP_SENDER?.trim();
  const templateId = Number(env.BREVO_WHATSAPP_TEMPLATE_ID);
  if (!apiKey || !sender || !Number.isInteger(templateId) || templateId <= 0) return null;
  const list = (env.BREVO_WHATSAPP_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return { apiKey, sender, templateId, templateLanguage: env.BREVO_WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "es", allowedRecipients: list.length ? list : undefined };
}

export class BrevoWhatsAppClient {
  constructor(readonly config: BrevoWhatsAppConfig, private readonly fetchImpl: typeof fetch = fetch) {}
  get canSend() { return true; }
  async sendTemplate(to: string, variables: Record<string, string>): Promise<string> {
    if (this.config.allowedRecipients && !this.config.allowedRecipients.includes(to)) throw new ProviderError("recipient_not_allowed", false);
    let response: Response;
    try {
      response = await this.fetchImpl("https://api.brevo.com/v3/whatsapp/sendTemplate", {
        method: "POST", headers: { "api-key": this.config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ senderNumber: this.config.sender, contactNumbers: [to], templateId: this.config.templateId, params: variables }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch { throw new ProviderError("whatsapp_unreachable", true); }
    const body = (await response.json().catch(() => ({}))) as { messageId?: string | number; messageIds?: Array<string | number> };
    if (!response.ok) throw new ProviderError(`whatsapp_http_${response.status}`, response.status === 429 || response.status >= 500);
    const id = body.messageId ?? body.messageIds?.[0];
    if (id === undefined) throw new ProviderError("whatsapp_bad_response", true);
    return String(id);
  }
}
