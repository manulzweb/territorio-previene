import { describe, expect, it, vi } from "vitest";
import { ensureAdmin, type AdminContext } from "../../src/auth/bootstrap-admin.js";

function fakeContext(existing = false) {
  const createUser = vi.fn(async () => ({ id: "u1" }));
  const linkAccount = vi.fn(async () => ({}));
  const ctx: AdminContext = {
    password: { hash: async (p) => `hash(${p})` },
    internalAdapter: { findUserByEmail: async () => (existing ? { id: "x" } : null), createUser, linkAccount },
  };
  return { ctx, createUser, linkAccount };
}
const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

describe("ensureAdmin", () => {
  it("does nothing when no admin variables are set", async () => {
    const { ctx, createUser } = fakeContext();
    expect(await ensureAdmin(async () => ctx, env({}))).toBe("skipped");
    expect(createUser).not.toHaveBeenCalled();
  });
  it("creates an admin with a hashed credential", async () => {
    const { ctx, createUser, linkAccount } = fakeContext();
    expect(await ensureAdmin(async () => ctx, env({ ADMIN_EMAIL: "a@b.co", ADMIN_PASSWORD: "una-clave-larga-1" }))).toBe("created");
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.co", role: "admin" }), expect.anything());
    expect(linkAccount).toHaveBeenCalledWith(expect.objectContaining({ providerId: "credential", password: "hash(una-clave-larga-1)" }));
  });
  it("is idempotent: an existing email is left untouched", async () => {
    const { ctx, createUser, linkAccount } = fakeContext(true);
    expect(await ensureAdmin(async () => ctx, env({ ADMIN_EMAIL: "a@b.co", ADMIN_PASSWORD: "una-clave-larga-1" }))).toBe("exists");
    expect(createUser).not.toHaveBeenCalled();
    expect(linkAccount).not.toHaveBeenCalled();
  });
  it("rejects a short password and a half-set pair", async () => {
    const { ctx } = fakeContext();
    await expect(ensureAdmin(async () => ctx, env({ ADMIN_EMAIL: "a@b.co", ADMIN_PASSWORD: "corta" }))).rejects.toThrow(/12/);
    await expect(ensureAdmin(async () => ctx, env({ ADMIN_EMAIL: "a@b.co" }))).rejects.toThrow(/juntos/);
  });
});
