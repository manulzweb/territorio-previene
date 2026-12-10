import { HttpException, HttpStatus } from "@nestjs/common";

/**
 * Fixed-window rate limiter kept in process memory. It protects the invitation endpoints (token guessing, QR
 * generation floods). One instance per window/limit; keys are user ids or client IPs, never tokens.
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly limit: number, private readonly windowMs: number, private readonly now: () => number = Date.now) {}

  /** Counts `cost` hits for `key`; throws 429 `RATE_LIMITED` once the window budget is spent. */
  consume(key: string, cost = 1): void {
    const now = this.now();
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
    const entry = this.hits.get(key);
    const current = entry && entry.resetAt > now ? entry : { count: 0, resetAt: now + this.windowMs };
    if (current.count + cost > this.limit) {
      throw new HttpException({ code: "RATE_LIMITED", message: "Demasiadas solicitudes. Intente de nuevo en un minuto." },
        HttpStatus.TOO_MANY_REQUESTS);
    }
    current.count += cost;
    this.hits.set(key, current);
  }
}
