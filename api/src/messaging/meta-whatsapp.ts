import { ProviderError } from "./provider-error.js";

export interface MetaWhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  apiVersion: string;
  templateName?: string;
  templateLanguage: string;
  /** Approved Authentication template (one code variable + copy-code button) used for phone verification codes. */
  otpTemplateName?: string;
  otpTemplateLanguage?: string;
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
    otpTemplateName: env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || undefined,
    otpTemplateLanguage: env.WHATSAPP_OTP_TEMPLATE_LANGUAGE?.trim() || undefined,
    allowedRecipients: list.length ? list : undefined,
  };
}

/** Minimal Meta WhatsApp Cloud API client. It uses fetch so tests can inject a fake transport. */
export class MetaWhatsAppClient {
  constructor(readonly config: MetaWhatsAppConfig, private readonly fetchImpl: typeof fetch = fetch) {}

  get canSend() { return Boolean(this.config.templateName); }

  get canSendOtp() { return Boolean(this.config.otpTemplateName); }

  private assertAllowed(to: string) {
    if (this.config.allowedRecipients && !this.config.allowedRecipients.includes(to)) {
      throw new ProviderError("recipient_not_allowed", false);
    }
  }

  async sendMessage(to: string, body: string, variables?: Record<string, string>): Promise<string> {
    this.assertAllowed(to);
    if (!this.config.templateName) throw new ProviderError("whatsapp_template_not_configured", false);
    const components = variables ? [{ type: "body", parameters: Object.keys(variables).sort().map((key) => ({ type: "text", text: variables[key] })) }] : [];
    return this.sendTemplate(to, this.config.templateName, this.config.templateLanguage, components);
  }

  /**
   * One-time code through an approved Authentication template. Meta only lets a business start a conversation with
   * a template, and codes must use the Authentication category: the code fills the body and the copy-code button.
   */
  async sendOtp(to: string, code: string): Promise<string> {
    this.assertAllowed(to);
    if (!this.config.otpTemplateName) throw new ProviderError("whatsapp_template_not_configured", false);
    return this.sendTemplate(to, this.config.otpTemplateName, this.config.otpTemplateLanguage ?? this.config.templateLanguage, [
      { type: "body", parameters: [{ type: "text", text: code }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
    ]);
  }

  private async sendTemplate(to: string, name: string, language: string, components: unknown[]): Promise<string> {
    const payload = {
      messaging_product: "whatsapp", to, type: "template",
      template: { name, language: { code: language }, components },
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
