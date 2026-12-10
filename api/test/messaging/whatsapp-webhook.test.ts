import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WhatsAppWebhookController, parseMetaStatuses, validateMetaSignature } from "../../src/messaging/whatsapp-webhook.controller.js";

const sign = (secret: string, body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
const payload = (statuses: object[]) => JSON.stringify({ entry: [{ changes: [{ value: { statuses } }] }] });

afterEach(() => vi.unstubAllEnvs());

describe("Meta WhatsApp webhook", () => {
  it("validates the HMAC signature of the raw body", () => {
    const body = Buffer.from(payload([]));
    expect(validateMetaSignature("s", body, sign("s", body.toString()))).toBe(true);
    expect(validateMetaSignature("s", body, sign("otro", body.toString()))).toBe(false);
    expect(validateMetaSignature("s", body, undefined)).toBe(false);
  });
  it("extracts statuses and error codes, ignoring malformed entries", () => {
    expect(parseMetaStatuses(JSON.parse(payload([
      { id: "wamid.1", status: "Delivered", recipient_id: "573001112233" },
      { id: "wamid.2", status: "failed", errors: [{ code: 131026 }] },
      { status: "sent" },
    ])))).toEqual([{ id: "wamid.1", status: "delivered", errorCode: null }, { id: "wamid.2", status: "failed", errorCode: "131026" }]);
    expect(parseMetaStatuses(null)).toEqual([]);
  });
  it("answers the GET handshake only with the right verify token", () => {
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "tok");
    const c = new WhatsAppWebhookController({} as never);
    expect(c.verify("subscribe", "tok", "123")).toBe("123");
    expect(() => c.verify("subscribe", "mal", "123")).toThrow();
    expect(() => c.verify("subscribe", "tok", undefined)).toThrow();
  });
  it("applies statuses on a signed POST and rejects bad signatures", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "s");
    const deliveryStatus = vi.fn(async () => true);
    const c = new WhatsAppWebhookController({ deliveryStatus } as never);
    const body = payload([{ id: "wamid.1", status: "read" }]);
    const ok = await c.receive({ body: Buffer.from(body), headers: { "x-hub-signature-256": sign("s", body) } });
    expect(ok).toEqual({ received: 1 });
    expect(deliveryStatus).toHaveBeenCalledWith("wamid.1", "read", null, "meta");
    await expect(c.receive({ body: Buffer.from(body), headers: { "x-hub-signature-256": "sha256=00" } })).rejects.toMatchObject({ status: 401 });
  });
  it("is 503 when the secret is not configured", async () => {
    await expect(new WhatsAppWebhookController({} as never).receive({ body: Buffer.alloc(0), headers: {} })).rejects.toMatchObject({ status: 503 });
  });
});
