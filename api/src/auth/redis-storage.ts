import type { SecondaryStorage } from "better-auth";
import { createClient } from "redis";

/**
 * Better Auth secondary storage on Redis (sessions + rate limit counters).
 * Only enabled when REDIS_URL is set; otherwise sessions stay in PostgreSQL.
 */
export function createRedisStorage(url: string): SecondaryStorage {
  const client = createClient({ url });
  client.on("error", (error: Error) => console.error("[redis] connection error:", error.message));
  const ready = client.connect();

  return {
    async get(key) {
      await ready;
      return client.get(key);
    },
    async getAndDelete(key) {
      await ready;
      return client.getDel(key);
    },
    async increment(key, ttl) {
      await ready;
      const [count] = await client.multi().incr(key).expire(key, ttl, "NX").exec();
      return Number(count);
    },
    async set(key, value, ttl) {
      await ready;
      if (ttl) await client.set(key, value, { expiration: { type: "EX", value: ttl } });
      else await client.set(key, value);
    },
    async delete(key) {
      await ready;
      await client.del(key);
    },
  };
}
