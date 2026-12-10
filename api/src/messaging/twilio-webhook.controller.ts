import { Body, Controller, Headers, HttpCode, Post, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { NotAudited } from "../audit/audit.interceptor.js";
import { MessagesService } from "./messages.service.js";
import { twilioConfigFromEnv, validateTwilioSignature } from "./twilio.js";

/**
 * Twilio delivery status callback (queued → sent → delivered / undelivered / failed). Anonymous on purpose: it is
 * authenticated by the X-Twilio-Signature header (HMAC-SHA1 of the exact callback URL and the form fields).
 * Only the provider message id, the status and the error code are used; phone numbers in the payload are ignored.
 */
@Controller("api/webhooks/twilio")
export class TwilioWebhookController {
  constructor(private readonly messages: MessagesService) {}

  @Post("status")
  @HttpCode(204)
  @AllowAnonymous()
  @NotAudited()
  async status(@Body() body: Record<string, unknown> | undefined, @Headers("x-twilio-signature") signature?: string) {
    const config = twilioConfigFromEnv(process.env);
    if (!config?.statusCallbackUrl) throw new ServiceUnavailableException("Twilio no está configurado");
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(body ?? {})) if (typeof value === "string") params[key] = value;
    if (!validateTwilioSignature(config.authToken, config.statusCallbackUrl, params, signature)) {
      throw new UnauthorizedException("Firma no válida");
    }
    const { MessageSid: sid, MessageStatus: status } = params;
    if (!sid || !status) return;
    await this.messages.deliveryStatus(sid, status.toLowerCase(), params.ErrorCode || null);
  }
}
