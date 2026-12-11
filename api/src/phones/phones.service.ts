import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { BadRequestException, ForbiddenException, GoneException, HttpException, HttpStatus, Inject, Injectable, Logger,
  ServiceUnavailableException } from "@nestjs/common";
import { ProviderError } from "../messaging/provider-error.js";
import { describeProviderError, TwilioClient, twilioConfigFromEnv } from "../messaging/twilio.js";
import { BrevoSmsClient, brevoSmsConfigFromEnv } from "../messaging/brevo-sms.js";
import { MetaWhatsAppClient, metaWhatsAppConfigFromEnv } from "../messaging/meta-whatsapp.js";
import { decryptPhone, encryptPhone, hashCode, hashPhone, maskPhone, normalizeColombianMobile } from "./phone.js";
import { type HouseholdRef, PHONE_STORE, type PhoneStore } from "./phone.store.js";

export const PHONE_TWILIO = Symbol("PHONE_TWILIO");
export const PHONE_BREVO_SMS = Symbol("PHONE_BREVO_SMS");
export const PHONE_META_WHATSAPP = Symbol("PHONE_META_WHATSAPP");

export const CODE_TTL_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 5;
export const RESEND_WAIT_MS = 60_000;
export const MAX_REQUESTS_PER_HOUR = 5;

export type VerificationChannel = "sms" | "whatsapp";

export function twilioForPhonesFromEnv(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): TwilioClient | null {
  if (env.APP_MODE !== "production" || env.MESSAGE_PROVIDER === "simulated") return null;
  const config = twilioConfigFromEnv(env);
  return config ? new TwilioClient(config, fetchImpl) : null;
}

export function brevoSmsForPhonesFromEnv(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): BrevoSmsClient | null {
  if (env.APP_MODE !== "production" || env.MESSAGE_PROVIDER === "simulated" || env.SMS_PROVIDER !== "brevo") return null;
  const config = brevoSmsConfigFromEnv(env);
  return config ? new BrevoSmsClient(config, fetchImpl) : null;
}

/** Meta WhatsApp for verification codes: only when an approved Authentication template is configured. */
export function metaWhatsAppForPhonesFromEnv(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): MetaWhatsAppClient | null {
  if (env.APP_MODE !== "production" || env.MESSAGE_PROVIDER === "simulated" || env.WHATSAPP_PROVIDER !== "meta") return null;
  const config = metaWhatsAppConfigFromEnv(env);
  return config ? new MetaWhatsAppClient(config, fetchImpl) : null;
}

const tooMany = (message: string, retryAfterSeconds?: number) =>
  new HttpException({ code: "RATE_LIMITED", message, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) }, HttpStatus.TOO_MANY_REQUESTS);

/**
 * Family phone registration: normalize (+57 mobile) → one-time code (Twilio Verify, or our own code sent by SMS/WhatsApp)
 * → verified number stored encrypted. Without Twilio credentials the flow runs in simulation and returns the code
 * to the screen, clearly marked as a demo, so the demonstration still works.
 */
@Injectable()
export class PhonesService {
  constructor(
    @Inject(PHONE_STORE) private readonly store: PhoneStore,
    @Inject(PHONE_TWILIO) private readonly twilio: TwilioClient | null,
    private readonly now: () => Date = () => new Date(),
    @Inject(PHONE_BREVO_SMS) private readonly brevoSms: BrevoSmsClient | null = null,
    @Inject(PHONE_META_WHATSAPP) private readonly metaWhatsApp: MetaWhatsAppClient | null = null,
  ) {}

  private readonly logger = new Logger(PhonesService.name);

  private get canSendSms() {
    return Boolean(this.twilio?.verifyEnabled || this.twilio?.canSendSms || this.brevoSms?.canSend);
  }

  private get canSendWhatsapp() {
    return Boolean(this.twilio?.verifyEnabled || this.twilio?.canSendWhatsapp || this.metaWhatsApp?.canSendOtp);
  }

  private get live() {
    return this.canSendSms || this.canSendWhatsapp;
  }

  /** Channels the family can pick for the code. In simulation both work (the code is shown on screen). */
  private get channels(): VerificationChannel[] {
    if (!this.live) return ["sms", "whatsapp"];
    return (["sms", "whatsapp"] as const).filter((c) => (c === "sms" ? this.canSendSms : this.canSendWhatsapp));
  }

  private async household(userId: string): Promise<HouseholdRef> {
    const household = await this.store.householdOf(userId);
    if (!household) throw new ForbiddenException("Su cuenta todavía no está vinculada a una vivienda");
    return household;
  }

  async status(userId: string) {
    const household = await this.household(userId);
    const phone = await this.store.getPhone(household);
    const pending = await this.store.openVerification(household);
    return {
      mode: this.live ? "live" as const : "simulation" as const,
      channels: this.channels,
      phone: phone ? { masked: phone.masked, verifiedAt: phone.verifiedAt.toISOString() } : null,
      pending: pending ? { masked: pending.phoneMasked, expiresAt: pending.expiresAt.toISOString() } : null,
    };
  }

  async requestCode(userId: string, rawPhone: unknown, channel: VerificationChannel = "sms") {
    const e164 = normalizeColombianMobile(rawPhone);
    if (!e164) throw new BadRequestException("Escriba un celular colombiano de 10 dígitos, por ejemplo 300 123 4567");
    if (channel !== "sms" && channel !== "whatsapp") throw new BadRequestException("Elija si quiere recibir el código por mensaje de texto o por WhatsApp");
    const household = await this.household(userId);
    const phoneHash = hashPhone(e164);
    const now = this.now();
    const recent = await this.store.countRequests(household, phoneHash, new Date(now.getTime() - 3_600_000));
    if (recent.lastAt && now.getTime() - recent.lastAt.getTime() < RESEND_WAIT_MS) {
      const wait = Math.ceil((RESEND_WAIT_MS - (now.getTime() - recent.lastAt.getTime())) / 1000);
      throw tooMany(`Espere ${wait} segundos para pedir otro código`, wait);
    }
    // Per-number limit stops anyone from using the form to flood somebody else's phone.
    if (recent.household >= MAX_REQUESTS_PER_HOUR || recent.phone >= MAX_REQUESTS_PER_HOUR) {
      throw tooMany("Pidió muchos códigos. Intente de nuevo en una hora.", 3600);
    }

    const id = randomUUID();
    const useVerify = Boolean(this.live && this.twilio?.verifyEnabled);
    const code = useVerify ? null : String(randomInt(0, 1_000_000)).padStart(6, "0");
    if (this.live) {
      const text = `PrevIA: su código para confirmar este celular es ${code}. Vence en 10 minutos. No lo comparta con nadie.`;
      try {
        if (useVerify) await this.twilio!.startVerify(e164, channel);
        else if (channel === "sms" && this.brevoSms) await this.brevoSms.sendSms(e164, text);
        else if (channel === "sms" && this.twilio?.canSendSms) await this.twilio.sendMessage({ channel, to: e164, body: text });
        else if (channel === "whatsapp" && this.metaWhatsApp?.canSendOtp) await this.metaWhatsApp.sendOtp(e164, code!);
        else if (channel === "whatsapp" && this.twilio?.canSendWhatsapp) await this.twilio.sendMessage({ channel, to: e164, body: text });
        else throw new ProviderError(`${channel}_sender_not_configured`, false);
      } catch (error) {
        // Only the channel and provider error code are logged: never the number or the code.
        const providerCode = error instanceof ProviderError ? error.code : error instanceof Error ? error.name : "unknown";
        this.logger.warn(`Verification code not sent (channel=${channel}, error=${providerCode})`);
        const reason = error instanceof ProviderError ? describeProviderError(error.code) : null;
        if (error instanceof ProviderError && !error.retryable && reason) {
          // Trial-account and permission problems are fixed in Twilio, not by the family: say what happened.
          throw new BadRequestException({ code: "CODE_NOT_SENT", message: `No pudimos enviar el código. ${reason}` });
        }
        throw new ServiceUnavailableException("No pudimos enviar el código. Revise el número e intente de nuevo en unos minutos.");
      }
    }
    await this.store.createVerification({
      id, household, phoneCiphertext: encryptPhone(e164), phoneHash, phoneMasked: maskPhone(e164),
      codeHash: code ? hashCode(code, id) : null, provider: useVerify ? "twilio_verify" : "local",
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    });
    return {
      masked: maskPhone(e164), expiresAt: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
      mode: this.live ? "live" as const : "simulation" as const,
      // Demo only: nothing was sent, so the screen shows the code. Never present when real delivery is on.
      ...(this.live ? {} : { demoCode: code }),
    };
  }

  async confirm(userId: string, rawCode: unknown) {
    if (typeof rawCode !== "string" || !/^\d{6}$/.test(rawCode.trim())) throw new BadRequestException("El código tiene 6 números");
    const code = rawCode.trim();
    const household = await this.household(userId);
    const verification = await this.store.openVerification(household);
    if (!verification) throw new GoneException({ code: "CODE_EXPIRED", message: "El código venció. Pida uno nuevo." });
    if (verification.attempts >= MAX_ATTEMPTS) {
      throw tooMany("Se acabaron los intentos. Pida un código nuevo.");
    }
    const phone = decryptPhone(verification.phoneCiphertext);
    let ok: boolean;
    if (verification.provider === "twilio_verify") {
      try {
        ok = await this.twilio!.checkVerify(phone, code);
      } catch {
        throw new ServiceUnavailableException("No pudimos revisar el código. Intente de nuevo.");
      }
    } else {
      const expected = Buffer.from(verification.codeHash ?? "");
      const given = Buffer.from(hashCode(code, verification.id));
      ok = expected.length === given.length && timingSafeEqual(expected, given);
    }
    if (!ok) {
      const attempts = await this.store.addAttempt(verification.id);
      throw new BadRequestException({ code: "CODE_INVALID",
        message: attempts >= MAX_ATTEMPTS ? "Código incorrecto. Se acabaron los intentos: pida uno nuevo."
          : `Código incorrecto. Le quedan ${MAX_ATTEMPTS - attempts} intentos.` });
    }
    await this.store.consume(verification.id);
    await this.store.savePhone(household, verification.phoneCiphertext, hashPhone(phone), verification.phoneMasked);
    return this.status(userId);
  }

  async remove(userId: string) {
    await this.store.removePhone(await this.household(userId));
    return this.status(userId);
  }
}
