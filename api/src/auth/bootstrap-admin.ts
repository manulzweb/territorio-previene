/**
 * Primer administrador. No hay registro libre, así que un despliegue nuevo no tiene a nadie que pueda entrar.
 * Con ADMIN_EMAIL y ADMIN_PASSWORD definidos, la API lo crea al arrancar. Es idempotente: si el correo ya existe
 * no hace nada ni cambia su contraseña, de modo que ADMIN_PASSWORD puede retirarse del entorno después.
 */
export const MIN_ADMIN_PASSWORD = 12;

export interface AdminContext {
  password: { hash(password: string): Promise<string> };
  internalAdapter: {
    findUserByEmail(email: string): Promise<unknown>;
    createUser(data: Record<string, unknown>, ctx?: unknown): Promise<{ id: string }>;
    linkAccount(data: Record<string, unknown>): Promise<unknown>;
  };
}

export type BootstrapResult = "created" | "exists" | "skipped";

export async function ensureAdmin(
  getContext: () => Promise<AdminContext>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<BootstrapResult> {
  const email = env.ADMIN_EMAIL?.trim();
  const password = env.ADMIN_PASSWORD;
  if (!email && !password) return "skipped";
  if (!email || !password) throw new Error("Defina ADMIN_EMAIL y ADMIN_PASSWORD juntos.");
  if (password.length < MIN_ADMIN_PASSWORD) {
    throw new Error(`ADMIN_PASSWORD debe tener al menos ${MIN_ADMIN_PASSWORD} caracteres.`);
  }
  const ctx = await getContext();
  if (await ctx.internalAdapter.findUserByEmail(email)) return "exists";
  const user = await ctx.internalAdapter.createUser(
    { email, name: env.ADMIN_NAME?.trim() || "Administrador", emailVerified: true, role: "admin" },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  return "created";
}
