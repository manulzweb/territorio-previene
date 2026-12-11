import webpush from "web-push";
import type { VapidConfig } from "./vapid.js";

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushOptions {
  /** Seconds the push service may keep the message while the phone is offline. */
  ttl: number;
  urgency: "very-low" | "low" | "normal" | "high";
  /** Same topic replaces an older undelivered message instead of piling up. */
  topic?: string;
}

/** Failure of a push attempt. `statusCode` is the push service's HTTP status (404/410 mean the device is gone). */
export class PushDeliveryError extends Error {
  constructor(readonly statusCode: number | null) {
    super(statusCode ? `push_http_${statusCode}` : "push_network_error");
  }
  /** The subscription no longer exists: unsubscribed, expired or the app was uninstalled. */
  get gone() { return this.statusCode === 404 || this.statusCode === 410; }
  /** Worth retrying: network failures, throttling and server errors. */
  get transient() { return this.statusCode === null || this.statusCode === 429 || this.statusCode >= 500; }
}

export interface PushSender {
  send(target: PushTarget, payload: string, options: PushOptions): Promise<void>;
}

/** Thin wrapper over the `web-push` library; injectable so tests never touch the network. */
export class WebPushSender implements PushSender {
  constructor(vapid: VapidConfig, private readonly lib: Pick<typeof webpush, "sendNotification"> & Partial<typeof webpush> = webpush) {
    this.lib.setVapidDetails?.(vapid.subject, vapid.publicKey, vapid.privateKey);
  }

  async send(target: PushTarget, payload: string, options: PushOptions): Promise<void> {
    try {
      await this.lib.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, payload,
        { TTL: options.ttl, urgency: options.urgency, topic: options.topic, timeout: 8000 });
    } catch (error) {
      const status = (error as { statusCode?: unknown }).statusCode;
      throw new PushDeliveryError(typeof status === "number" ? status : null);
    }
  }
}
