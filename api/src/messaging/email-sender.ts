import { Logger } from "@nestjs/common";
import { ProviderError } from "./provider-error.js";
import { ResendEmailSender, resendConfigFromEnv } from "./email-resend.js";

export interface EmailInput { to: string; subject: string; text: string; html: string | null; idempotencyKey: string }
export interface EmailSender { send(input: EmailInput): Promise<string> }

export interface SendGridConfig { apiKey: string; from: string; replyTo?: string; allowedRecipients?: string[] }

export function sendGridConfigFromEnv(env: NodeJS.ProcessEnv): SendGridConfig | null {
  const apiKey = env.SENDGRID_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return null;
  const list = (env.EMAIL_ALLOWED_RECIPIENTS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return { apiKey, from, replyTo: env.EMAIL_REPLY_TO?.trim() || undefined, allowedRecipients: list.length ? list : undefined };
}

/** `PrevIA <avisos@x.co>` or `avisos@x.co` → { email, name }. */
export function parseAddress(value: string): { email: string; name?: string } {
  const match = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return match ? { email: match[2].trim(), ...(match[1].trim() ? { name: match[1].trim() } : {}) } : { email: value.trim() };
}

/** Twilio Email = SendGrid: v3 Mail Send API (fetch only). The sender address must be verified in SendGrid. */
export class SendGridEmailSender implements EmailSender {
  constructor(private readonly config: SendGridConfig, private readonly fetchImpl: typeof fetch = fetch) {}

  async send(input: EmailInput): Promise<string> {
    const list = this.config.allowedRecipients;
    if (list && !list.includes(input.to.toLowerCase())) throw new ProviderError("recipient_not_allowed", false);
    let response: Response;
    try {
      response = await this.fetchImpl("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: input.to }] }],
          from: parseAddress(this.config.from),
          ...(this.config.replyTo ? { reply_to: parseAddress(this.config.replyTo) } : {}),
          subject: input.subject,
          // SendGrid requires text/plain before text/html.
          content: [{ type: "text/plain", value: input.text }, ...(input.html ? [{ type: "text/html", value: input.html }] : [])],
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderError("email_unreachable", true);
    }
    if (!response.ok) throw new ProviderError(`email_http_${response.status}`, response.status === 429 || response.status >= 500);
    return response.headers.get("x-message-id") ?? `sg_${input.idempotencyKey}`;
  }
}

/** EMAIL_PROVIDER=sendgrid|resend; without it, whichever API key exists (SendGrid first, it comes with the Twilio account). */
export function emailSenderFromEnv(env: NodeJS.ProcessEnv, fetchImpl: typeof fetch = fetch): EmailSender | null {
  const choice = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (choice && choice !== "sendgrid" && choice !== "resend") {
    new Logger("EmailSender").warn(`EMAIL_PROVIDER=${choice} is not supported (use sendgrid or resend): email stays simulated`);
    return null;
  }
  const sendgrid = choice !== "resend" ? sendGridConfigFromEnv(env) : null;
  if (sendgrid) return new SendGridEmailSender(sendgrid, fetchImpl);
  const resend = choice !== "sendgrid" ? resendConfigFromEnv(env) : null;
  return resend ? new ResendEmailSender(resend, fetchImpl) : null;
}
