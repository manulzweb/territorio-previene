export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  /** `mailto:` or `https:` contact the push services can use to reach the sender. */
  subject: string;
}

/**
 * VAPID keys come from the environment (never from git): `npm run push:keys` prints a fresh pair.
 * Returns null when they are missing or malformed, which keeps the push channel in simulation.
 */
export function vapidFromEnv(env: NodeJS.ProcessEnv): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  // Public key: uncompressed P-256 point (65 bytes), private key: 32 bytes, both base64url.
  if (Buffer.from(publicKey, "base64url").length !== 65 || Buffer.from(privateKey, "base64url").length !== 32) return null;
  if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}
