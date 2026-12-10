import { randomUUID } from "node:crypto";
import { BadRequestException } from "@nestjs/common";

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  simulated: boolean;
}

/** Hosts of the browser vendors' push services. Extend with PUSH_ENDPOINT_HOSTS (comma separated suffixes). */
const DEFAULT_HOSTS = [
  "fcm.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com", "push.apple.com",
  "notify.windows.com", "web.push.apple.com",
];

export function allowedHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const extra = (env.PUSH_ENDPOINT_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return [...DEFAULT_HOSTS, ...extra];
}

const invalid = (message: string) => new BadRequestException({ code: "VALIDATION_ERROR", message });

/**
 * Validates what the browser's `PushSubscription.toJSON()` produced. The server will POST to this URL, so only https
 * endpoints of known push services are accepted (no SSRF to internal addresses).
 * `simulated` devices (`sim:<id>`) exist only while VAPID keys are not configured.
 */
export function parseSubscription(body: unknown, opts: { allowSimulated: boolean; hosts?: string[] }): PushSubscriptionInput {
  if (typeof body !== "object" || body === null) throw invalid("Suscripción inválida");
  const b = body as { simulated?: unknown; subscription?: unknown };
  if (b.simulated === true) {
    if (!opts.allowSimulated) throw invalid("El modo de demostración no está disponible");
    return { endpoint: `sim:${randomUUID()}`, p256dh: null, auth: null, simulated: true };
  }
  const s = (b.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof s.endpoint !== "string" || s.endpoint.length > 2048) throw invalid("Suscripción inválida");
  let url: URL;
  try { url = new URL(s.endpoint); } catch { throw invalid("Suscripción inválida"); }
  const host = url.hostname.toLowerCase();
  const hosts = opts.hosts ?? allowedHosts();
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")
    || !hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
    throw invalid("El servicio de avisos de este navegador no es compatible");
  }
  const { p256dh, auth } = s.keys ?? {};
  if (typeof p256dh !== "string" || typeof auth !== "string"
    || Buffer.from(p256dh, "base64url").length !== 65 || Buffer.from(auth, "base64url").length !== 16) {
    throw invalid("Suscripción inválida");
  }
  return { endpoint: url.toString(), p256dh, auth, simulated: false };
}

/** "Chrome · Android": a coarse label so a person can recognize the device, never the raw user agent. */
export function deviceLabel(userAgent: string | undefined): string {
  const ua = userAgent ?? "";
  const os = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : null;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari" : null;
  return [browser, os].filter(Boolean).join(" · ") || "Celular";
}
