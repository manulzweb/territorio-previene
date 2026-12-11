import { Controller, ForbiddenException, Get, HttpCode, Post, Query, Req, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NotAudited } from "../audit/audit.interceptor.js";
import { MessagesService } from "./messages.service.js";

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, exact raw body). */
export function validateMetaSignature(appSecret: string, rawBody: Buffer, header: string | undefined): boolean {
  if (!header) return false;
  return safeEqual(`sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`, header);
}

export interface MetaStatus { id: string; status: string; errorCode: string | null }

/** Delivery statuses of a Meta webhook payload (sent, delivered, read, failed). Phone numbers are ignored. */
export function parseMetaStatuses(payload: unknown): MetaStatus[] {
  const out: MetaStatus[] = [];
  const entries = (payload as { entry?: unknown[] } | null)?.entry;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    for (const change of Array.isArray(changes) ? changes : []) {
      const statuses = (change as { value?: { statuses?: unknown[] } })?.value?.statuses;
      for (const s of Array.isArray(statuses) ? statuses : []) {
        const { id, status, errors } = s as { id?: unknown; status?: unknown; errors?: { code?: unknown }[] };
        if (typeof id !== "string" || typeof status !== "string") continue;
        const code = errors?.[0]?.code;
        out.push({ id, status: status.toLowerCase(), errorCode: code === undefined ? null : String(code) });
      }
    }
  }
  return out;
}

/**
 * Meta WhatsApp Cloud API webhook. Anonymous on purpose: the GET handshake is checked against WHATSAPP_VERIFY_TOKEN and
 * every POST is authenticated by the X-Hub-Signature-256 HMAC (WHATSAPP_APP_SECRET). Callback URL to register in Meta:
 * https://<dominio>/api/webhooks/whatsapp
 */
@Controller("api/webhooks/whatsapp")
export class WhatsAppWebhookController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @AllowAnonymous()
  @NotAudited()
  verify(@Query("hub.mode") mode?: string, @Query("hub.verify_token") token?: string, @Query("hub.challenge") challenge?: string): string {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
    if (!expected) throw new ServiceUnavailableException("WhatsApp no está configurado");
    if (mode !== "subscribe" || !token || !challenge || !safeEqual(token, expected)) throw new ForbiddenException("Token no válido");
    return challenge;
  }

  @Post()
  @HttpCode(200)
  @AllowAnonymous()
  @NotAudited()
  async receive(@Req() req: { body?: unknown; headers: Record<string, string | string[] | undefined> }) {
    const secret = process.env.WHATSAPP_APP_SECRET?.trim();
    if (!secret) throw new ServiceUnavailableException("WhatsApp no está configurado");
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const header = req.headers["x-hub-signature-256"];
    if (!validateMetaSignature(secret, raw, Array.isArray(header) ? header[0] : header)) throw new UnauthorizedException("Firma no válida");
    let payload: unknown;
    try { payload = JSON.parse(raw.toString("utf-8")); } catch { return { received: 0 }; }
    const statuses = parseMetaStatuses(payload);
    for (const s of statuses) await this.messages.deliveryStatus(s.id, s.status, s.errorCode, "meta");
    return { received: statuses.length };
  }
}
