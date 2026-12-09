import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin } from "better-auth/plugins/admin";
import { Pool } from "pg";
import { ac, roles } from "./roles.js";

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret && process.env.NODE_ENV === "production") {
  throw new Error("BETTER_AUTH_SECRET es obligatorio en producción");
}

export const auth = betterAuth({
  appName: "Territorio Previene",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: secret ?? "dev-only-secret-change-me-dev-only-secret",
  trustedOrigins: (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(","),
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  // Los usuarios los crea un admin (o se registran con enlace de familia, P1): sin registro libre.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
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
      if (ctx.path === "/admin/ban-user") {
        const userId = (ctx.body as { userId?: string } | undefined)?.userId;
        if (userId) {
          const target = await ctx.context.internalAdapter.findUserById(userId);
          if ((target as { role?: string } | null)?.role === "admin") {
            throw new APIError("FORBIDDEN", { message: "Un admin no puede desactivar a otro admin." });
          }
        }
      }
    }),
  },
});
