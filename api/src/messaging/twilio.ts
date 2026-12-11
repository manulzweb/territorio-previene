import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderError } from "./provider-error.js";

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  /** Messaging Service SID (preferred) or a purchased sender number in E.164. One of the two is required for SMS. */
  messagingServiceSid?: string;
  smsFrom?: string;
  /** WhatsApp sender in E.164 (production) or the sandbox number (+14155238886). Sent as `whatsapp:<number>`. */
  whatsappFrom?: string;
  /** Approved WhatsApp template (Content SID, HX...). Needed to start conversations outside the 24-hour window. */
  whatsappContentSid?: string;
  verifyServiceSid?: string;
  /** Public https URL of this API, used for the delivery status callback. */
  statusCallbackUrl?: string;
  /** Optional safety net for staging: when set, nothing is sent to numbers outside this list. */
  allowedRecipients?: string[];
}

export function twilioConfigFromEnv(env: NodeJS.ProcessEnv): TwilioConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.TWILIO_AUTH_TOKEN?.trim();
  if (!accountSid || !authToken) return null;
  const base = (env.TWILIO_WEBHOOK_BASE_URL || env.PUBLIC_API_URL || env.BETTER_AUTH_URL || "").replace(/\/+$/, "");
  const list = (env.TWILIO_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    accountSid, authToken,
    messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID?.trim() || undefined,
    smsFrom: env.TWILIO_SMS_FROM?.trim() || undefined,
    whatsappFrom: env.TWILIO_WHATSAPP_FROM?.trim() || undefined,
    whatsappContentSid: env.TWILIO_WHATSAPP_CONTENT_SID?.trim() || undefined,
    verifyServiceSid: env.TWILIO_VERIFY_SERVICE_SID?.trim() || undefined,
    statusCallbackUrl: base ? `${base}${TWILIO_STATUS_PATH}` : undefined,
    allowedRecipients: list.length ? list : undefined,
  };
}

export const TWILIO_STATUS_PATH = "/api/webhooks/twilio/status";

type FetchLike = typeof fetch;

/**
 * Twilio request signature: base64(HMAC-SHA1(authToken, url + sorted POST params as name+value)).
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params).sort().reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}

export function validateTwilioSignature(authToken: string, url: string, params: Record<string, string>, header: string | undefined): boolean {
  if (!header) return false;
  const expected = Buffer.from(twilioSignature(authToken, url, params));
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Minimal Twilio REST client (fetch only, no SDK) so it can be mocked in tests. */
export class TwilioClient {
  constructor(readonly config: TwilioConfig, private readonly fetchImpl: FetchLike = fetch) {}

  get canSendSms() { return Boolean(this.config.messagingServiceSid || this.config.smsFrom); }
  get canSendWhatsapp() { return Boolean(this.config.whatsappFrom); }

  assertAllowed(to: string) {
    const list = this.config.allowedRecipients;
    if (list && !list.includes(to)) throw new ProviderError("recipient_not_allowed", false);
  }

  private async post(url: string, form: Record<string, string>): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(form).toString(),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderError("twilio_unreachable", true);
    }
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      // Only the numeric Twilio error code is kept: never the payload (it can echo the phone number).
      const code = typeof body.code === "number" ? `twilio_${body.code}` : `twilio_http_${response.status}`;
      const retryable = (response.status === 429 || response.status >= 500) && !isPermanentProviderError(code);
      throw new ProviderError(code, retryable);
    }
    return body;
  }

  /** Sends one SMS or WhatsApp message. `to` is E.164 (+573001234567). Returns the Twilio message SID. */
  async sendMessage(input: { channel: "sms" | "whatsapp"; to: string; body: string;
    whatsappTemplate?: Record<string, string> }): Promise<string> {
    this.assertAllowed(input.to);
    const whatsapp = input.channel === "whatsapp";
    if (whatsapp ? !this.canSendWhatsapp : !this.canSendSms) throw new ProviderError(`${input.channel}_sender_not_configured`, false);
    const form: Record<string, string> = { To: whatsapp ? `whatsapp:${input.to}` : input.to };
    if (whatsapp) form.From = `whatsapp:${this.config.whatsappFrom}`;
    else if (this.config.messagingServiceSid) form.MessagingServiceSid = this.config.messagingServiceSid;
    else form.From = this.config.smsFrom!;
    if (whatsapp && this.config.whatsappContentSid && input.whatsappTemplate) {
      form.ContentSid = this.config.whatsappContentSid;
      form.ContentVariables = JSON.stringify(input.whatsappTemplate);
    } else {
      form.Body = input.body;
    }
    if (this.config.statusCallbackUrl) form.StatusCallback = this.config.statusCallbackUrl;
    const body = await this.post(
      `https://api.twilio.com/2010-04-01/Accounts/${this.config.accountSid}/Messages.json`, form);
    if (typeof body.sid !== "string") throw new ProviderError("twilio_bad_response", true);
    return body.sid;
  }

  get verifyEnabled() { return Boolean(this.config.verifyServiceSid); }

  async startVerify(to: string, channel: "sms" | "whatsapp"): Promise<void> {
    this.assertAllowed(to);
    await this.post(`https://verify.twilio.com/v2/Services/${this.config.verifyServiceSid}/Verifications`,
      { To: to, Channel: channel, Locale: "es" });
  }

  async checkVerify(to: string, code: string): Promise<boolean> {
    try {
      const body = await this.post(`https://verify.twilio.com/v2/Services/${this.config.verifyServiceSid}/VerificationCheck`,
        { To: to, Code: code });
      return body.status === "approved";
    } catch (error) {
      // 404 = no pending verification (expired or already used): the code is simply not valid.
      if (error instanceof ProviderError && error.code === "twilio_20404") return false;
      throw error;
    }
  }
}

/**
 * Plain-Spanish reason for the provider errors people can fix (trial account limits, unverified recipient, geo
 * permissions, daily limits). Shown in the queue dashboard and, for the family, when a code cannot be sent.
 * https://www.twilio.com/docs/api/errors
 */
const PROVIDER_ERRORS: Record<string, { text: string; retryable: boolean }> = {
  recipient_not_allowed: { text: "El número no está en la lista de destinatarios permitidos (modo de pruebas).", retryable: false },
  no_verified_recipient: { text: "La familia no tiene un celular confirmado o un correo registrado.", retryable: false },
  twilio_21608: { text: "Cuenta de prueba de Twilio: el número destino no está verificado en Twilio.", retryable: false },
  twilio_21408: { text: "Twilio no tiene habilitado el envío a Colombia (permisos geográficos).", retryable: false },
  twilio_21211: { text: "El número no es válido.", retryable: false },
  twilio_21614: { text: "El número no es un celular que pueda recibir mensajes.", retryable: false },
  twilio_21610: { text: "La persona canceló los mensajes de este remitente (STOP).", retryable: false },
  twilio_63015: { text: "WhatsApp (sandbox): el celular no se ha unido al sandbox o pasaron 72 horas.", retryable: false },
  twilio_63016: { text: "WhatsApp: fuera de la ventana de 24 horas solo se puede enviar una plantilla aprobada.", retryable: false },
  twilio_63007: { text: "WhatsApp: el remitente no está configurado en Twilio.", retryable: false },
  twilio_63038: { text: "Twilio alcanzó el límite diario de mensajes de WhatsApp de la cuenta.", retryable: false },
  twilio_20429: { text: "Twilio limitó las solicitudes por exceso de envíos. Se reintenta.", retryable: true },
  twilio_20003: { text: "Credenciales de Twilio inválidas (revise ACCOUNT_SID y AUTH_TOKEN).", retryable: false },
  twilio_30003: { text: "El celular estaba apagado o fuera de cobertura y el mensaje no llegó.", retryable: false },
  twilio_30005: { text: "El número no existe o está desconectado.", retryable: false },
  twilio_30006: { text: "El número es fijo o el operador no lo puede recibir.", retryable: false },
  twilio_60203: { text: "Se alcanzó el máximo de códigos para este número. Intente más tarde.", retryable: false },
  twilio_60410: { text: "Twilio bloqueó el número por sospecha de fraude.", retryable: false },
  twilio_http_429: { text: "Límite diario o por minuto de la cuenta alcanzado. Se reintenta.", retryable: true },
  sms_sender_not_configured: { text: "El envío por mensaje de texto todavía no está disponible.", retryable: false },
  whatsapp_sender_not_configured: { text: "El envío por WhatsApp todavía no está disponible. Elija mensaje de texto.", retryable: false },
  // Brevo transactional SMS (https://developers.brevo.com/reference/sendtransacsms)
  sms_http_400: { text: "Brevo rechazó el SMS: revise el remitente (BREVO_SMS_SENDER) y que el número sea un celular válido.", retryable: false },
  sms_http_401: { text: "La llave de Brevo no es válida (BREVO_API_KEY).", retryable: false },
  sms_http_402: { text: "La cuenta de Brevo no tiene créditos de SMS.", retryable: false },
  sms_http_403: { text: "La cuenta de Brevo no tiene permiso para enviar SMS.", retryable: false },
  // Meta WhatsApp Cloud API (https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes)
  whatsapp_template_not_configured: { text: "WhatsApp: falta la plantilla aprobada en la configuración.", retryable: false },
  whatsapp_http_400: { text: "WhatsApp rechazó el mensaje: revise que la plantilla exista, esté aprobada y el número tenga WhatsApp.", retryable: false },
  whatsapp_http_401: { text: "El token de WhatsApp no es válido o venció (WHATSAPP_ACCESS_TOKEN).", retryable: false },
  whatsapp_http_403: { text: "El token de WhatsApp no tiene permiso para enviar mensajes.", retryable: false },
  email_http_429: { text: "El proveedor de correo alcanzó el límite diario de envíos. Se reintenta.", retryable: true },
  email_http_401: { text: "La llave del proveedor de correo no es válida.", retryable: false },
  email_http_403: { text: "El remitente del correo no está verificado en el proveedor.", retryable: false },
};

export const describeProviderError = (code: string | null | undefined): string | null =>
  (code && PROVIDER_ERRORS[code]?.text) || null;

/** Error codes that retrying cannot fix: they stop right away and show the reason in the dashboard. */
export const isPermanentProviderError = (code: string) => PROVIDER_ERRORS[code]?.retryable === false;
