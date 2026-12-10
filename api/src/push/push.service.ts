import { ConflictException, ForbiddenException, Inject, Injectable, Logger } from "@nestjs/common";
import { ProviderError } from "../messaging/provider-error.js";
import { type FamilyHousehold, PUSH_STORE, type PushDevice, type PushStore } from "./push.store.js";
import { deviceLabel, parseSubscription } from "./subscription.js";
import { type PushOptions, type PushSender, PushDeliveryError } from "./web-push-sender.js";
import type { VapidConfig } from "./vapid.js";

export const PUSH_SENDER = Symbol("PUSH_SENDER");
export const PUSH_VAPID = Symbol("PUSH_VAPID");
export const PUSH_SERVICE = Symbol("PUSH_SERVICE");

/** What the service worker receives (`sw.js` builds the notification from it). Keep it small: push payloads cap near 4 KB. */
export interface PushPayload {
  title: string;
  body: string;
  /** Same-origin path or absolute https link opened when the person taps the notification. */
  url: string;
  /** Risk level, so critical alerts stay on screen until the person reacts. */
  level?: "low" | "medium" | "high" | "critical";
  /** A notification with the same tag replaces the previous one. */
  tag?: string;
  test?: boolean;
}

export interface DeliveryOutcome {
  /** Devices the push service accepted. */
  delivered: number;
  /** Devices removed because the push service said they are gone (404/410). */
  expired: number;
  /** Devices that failed for a reason worth retrying. */
  transient: number;
  /** Devices the push service refused for good (bad VAPID keys, payload too large...). They are kept. */
  rejected: number;
}

const OPTIONS_BY_LEVEL: Record<NonNullable<PushPayload["level"]>, PushOptions> = {
  critical: { ttl: 6 * 3600, urgency: "high" },
  high: { ttl: 6 * 3600, urgency: "high" },
  medium: { ttl: 12 * 3600, urgency: "normal" },
  low: { ttl: 24 * 3600, urgency: "low" },
};

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @Inject(PUSH_STORE) private readonly store: PushStore,
    @Inject(PUSH_SENDER) private readonly sender: PushSender | null,
    @Inject(PUSH_VAPID) private readonly vapid: VapidConfig | null,
  ) {}

  /** True when VAPID keys are set: pushes really leave the server. Otherwise every device is a demo device. */
  get live() { return this.sender !== null; }

  private async household(userId: string): Promise<FamilyHousehold> {
    const household = await this.store.householdOf(userId);
    if (!household) throw new ForbiddenException("Se requiere un enlace de familia válido");
    return household;
  }

  async status(userId: string) {
    const household = await this.household(userId);
    const devices = await this.store.devices(household.householdId);
    return {
      mode: this.live ? "live" as const : "simulation" as const,
      publicKey: this.vapid?.publicKey ?? null,
      enabled: devices.length > 0 && await this.store.consented(household),
      devices: devices.length,
    };
  }

  async subscribe(userId: string, body: unknown, userAgent?: string) {
    const household = await this.household(userId);
    const input = parseSubscription(body, { allowSimulated: !this.live });
    if (!this.live && !input.simulated) {
      throw new ConflictException("Los avisos en el celular todavía no están configurados en este servidor");
    }
    const { devices } = await this.store.subscribe(household, userId, input, input.simulated ? "Celular de demostración" : deviceLabel(userAgent));
    return { enabled: true, devices };
  }

  async unsubscribe(userId: string, endpoint: unknown) {
    const household = await this.household(userId);
    const target = typeof endpoint === "string" && endpoint.length <= 2048 ? endpoint : null;
    const { devices } = await this.store.unsubscribe(household, target);
    return { enabled: devices > 0, devices };
  }

  /** The "Enviar aviso de prueba" button: same path as a real alert, clearly labeled as a test. */
  async sendTest(userId: string) {
    const household = await this.household(userId);
    const payload: PushPayload = {
      title: "PrevIA · Aviso de prueba",
      body: "Así le llegarán los avisos de lluvia a este celular. No tiene que hacer nada.",
      url: "/familia", tag: "prevenia-test", test: true,
    };
    try {
      const outcome = await this.deliver(household.householdId, payload);
      return { sent: outcome.delivered, simulated: !this.live, notification: payload };
    } catch (error) {
      if (error instanceof ProviderError && error.code === "no_active_subscription") {
        throw new ConflictException("Primero active los avisos en este celular");
      }
      throw error;
    }
  }

  /**
   * Sends to every active device of a household. Throws a ProviderError the message queue understands:
   * non-retryable when there is nobody to reach, retryable when only transient failures remain.
   * In simulation nothing leaves the server and the call reports every device as delivered.
   */
  async deliver(householdId: string, payload: PushPayload): Promise<DeliveryOutcome> {
    const devices = await this.store.devices(householdId);
    if (!devices.length) throw new ProviderError("no_active_subscription", false);
    if (!this.sender) return { delivered: devices.length, expired: 0, transient: 0, rejected: 0 };

    const body = JSON.stringify(payload);
    const options: PushOptions = { ...OPTIONS_BY_LEVEL[payload.level ?? "medium"], topic: payload.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined };
    const outcome: DeliveryOutcome = { delivered: 0, expired: 0, transient: 0, rejected: 0 };
    await Promise.all(devices.map(async (device) => {
      const result = await this.sendOne(device, body, options);
      outcome[result]++;
    }));
    if (outcome.delivered === 0) {
      if (outcome.transient > 0) throw new ProviderError("push_transient_failure", true);
      throw new ProviderError(outcome.rejected > 0 ? "push_rejected" : "subscription_expired", false);
    }
    return outcome;
  }

  private async sendOne(device: PushDevice, body: string, options: PushOptions): Promise<keyof DeliveryOutcome> {
    if (device.simulated || !device.p256dh || !device.auth) {
      await this.store.expire(device.id, "simulated_device");
      return "expired";
    }
    try {
      await this.sender!.send({ endpoint: device.endpoint, p256dh: device.p256dh, auth: device.auth }, body, options);
      await this.store.markDelivered(device.id);
      return "delivered";
    } catch (error) {
      const failure = error instanceof PushDeliveryError ? error : new PushDeliveryError(null);
      if (failure.gone) {
        await this.store.expire(device.id, "endpoint_expired");
        return "expired";
      }
      // Never log the endpoint: it is a capability URL.
      this.logger.warn(`push to device ${device.id} failed: ${failure.message}`);
      await this.store.markError(device.id, failure.message);
      return failure.transient ? "transient" : "rejected";
    }
  }
}
