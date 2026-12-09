import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin } from "better-auth/plugins/admin";
import { Pool } from "pg";
import { createRedisStorage } from "./redis-storage.js";
import { ac, roles } from "./roles.js";

// The development fallback secret is public: only allowed when NODE_ENV is explicitly development or test.
const secret = process.env.BETTER_AUTH_SECRET;
const allowDevSecret = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
if (!secret && !allowDevSecret) {
  throw new Error("BETTER_AUTH_SECRET is required (set NODE_ENV=development to use the local fallback)");
}

// Sessions and rate-limit counters go to Redis when REDIS_URL is set; otherwise PostgreSQL.
const redisStorage = process.env.REDIS_URL ? createRedisStorage(process.env.REDIS_URL) : undefined;

// Admin plugin endpoints that must never target another admin (D-029).
const ADMIN_PROTECTED_PATHS = new Set(["/admin/ban-user", "/admin/set-role", "/admin/set-user-password", "/admin/update-user"]);

export const auth = betterAuth({
  appName: "Territorio Previene",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: secret ?? "dev-only-secret-change-me-dev-only-secret",
  trustedOrigins: (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(","),
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  secondaryStorage: redisStorage,
  // Los usuarios los crea un admin (o se registran con enlace de familia, P1): sin registro libre.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  // Session refresh system (docs/security/AUDIT-2026-12-09.md §4):
  // - session token (refresh): opaque HttpOnly cookie stored server-side, revocable, 8 h max without activity;
  // - rolling refresh: the session expiry is extended at most every 15 min while the user is active;
  // - cookie cache (short-lived access): signed + encrypted cookie valid 5 min, then re-validated server-side,
  //   so a ban, role change or revocation takes effect within 5 min;
  // - freshAge: sensitive actions can require a login younger than 10 min.
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 15,
    freshAge: 60 * 10,
    storeSessionInDatabase: Boolean(redisStorage),
    cookieCache: { enabled: true, maxAge: 60 * 5, strategy: "jwe" },
  },
  // Brute force protection (audit H-02). Enabled in every environment, persisted (not in memory).
  rateLimit: {
    enabled: true,
    storage: redisStorage ? "secondary-storage" : "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/admin/*": { window: 60, max: 30 },
    },
  },
  advanced: {
    // nginx overwrites X-Real-IP with the TCP peer address; the API port is not published (audit H-03, B-02).
    ipAddress: { ipAddressHeaders: ["x-real-ip"] },
    useSecureCookies: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
  },
  plugins: [
    admin({
      ac,
      roles,
      adminRoles: ["admin"],
      defaultRole: "familia",
      bannedUserMessage: "Usuario desactivado. Contacte a un administrador.",
    }),
  ],
  hooks: {
    // Reglas de D-029/D-030: un admin no desactiva a otro admin; no hay borrado físico.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/admin/remove-user") {
        throw new APIError("FORBIDDEN", { message: "No existe borrado físico: use desactivar (soft delete)." });
      }
      if (ADMIN_PROTECTED_PATHS.has(ctx.path)) {
        const userId = (ctx.body as { userId?: string } | undefined)?.userId;
        const actorId = ctx.context.session?.user.id;
        if (userId && userId !== actorId) {
          const target = await ctx.context.internalAdapter.findUserById(userId);
          if ((target as { role?: string } | null)?.role === "admin") {
            throw new APIError("FORBIDDEN", { message: "Un admin no puede desactivar ni modificar a otro admin." });
          }
        }
      }
    }),
  },
});
