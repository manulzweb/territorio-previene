import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Normalizes a Colombian mobile number to E.164 (+57 3XX XXX XXXX). Accepts spaces, dashes, parentheses,
 * a leading +57 / 57 / 0057. Landlines and numbers from other countries are rejected.
 */
export function normalizeColombianMobile(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 30) return null;
  let digits = input.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  digits = digits.replace(/^\+/, "").replace(/^00/, "");
  if (digits.length === 12 && digits.startsWith("57")) digits = digits.slice(2);
  return /^3\d{9}$/.test(digits) ? `+57${digits}` : null;
}

/** "+57 *** *** 4567": enough for the person to recognize it, useless to anyone else. */
export function maskPhone(e164: string): string {
  return `+57 *** *** ${e164.slice(-4)}`;
}

function masterSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.PHONE_ENCRYPTION_KEY || env.BETTER_AUTH_SECRET;
  if (secret) return secret;
  if (env.NODE_ENV === "production" || env.APP_MODE === "production") {
    throw new Error("PHONE_ENCRYPTION_KEY (or BETTER_AUTH_SECRET) is required to store phone numbers in production");
  }
  return "dev-only-phone-secret";
}

function keys(env: NodeJS.ProcessEnv = process.env) {
  const ikm = Buffer.from(masterSecret(env), "utf8");
  const derive = (info: string) => Buffer.from(hkdfSync("sha256", ikm, "territorio-previene", info, 32));
  return { enc: derive("phone-encryption"), mac: derive("phone-hash") };
}

/** AES-256-GCM, output `v1.<iv>.<tag>.<data>` (base64url). */
export function encryptPhone(e164: string, env: NodeJS.ProcessEnv = process.env): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys(env).enc, iv);
  const data = Buffer.concat([cipher.update(e164, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptPhone(ciphertext: string, env: NodeJS.ProcessEnv = process.env): string {
  const [version, iv, tag, data] = ciphertext.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unsupported phone ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", keys(env).enc, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** Keyed hash: lets the database rate-limit and deduplicate by number without reading it. */
export function hashPhone(e164: string, env: NodeJS.ProcessEnv = process.env): string {
  return createHmac("sha256", keys(env).mac).update(e164).digest("hex");
}

export function hashCode(code: string, verificationId: string, env: NodeJS.ProcessEnv = process.env): string {
  return createHmac("sha256", keys(env).mac).update(`${verificationId}:${code}`).digest("hex");
}
