import { describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { SessionsService, toSessionView } from "../../src/sessions/sessions.service.js";

const fakePool = (rows: unknown[]) => ({ query: async () => ({ rows }) }) as unknown as Pool;

describe("sessions", () => {
  it("never exposes the session token", () => {
    const view = toSessionView({ id: "s1", token: "secret-token", userId: "u1", createdAt: new Date(0), updatedAt: new Date(0),
      expiresAt: new Date(1000), ipAddress: "10.0.0.1", userAgent: "UA" });
    expect(Object.keys(view).sort()).toEqual(["createdAt", "expiresAt", "id", "ipAddress", "updatedAt", "userAgent"]);
    expect(JSON.stringify(view)).not.toContain("secret-token");
  });

  it("an admin cannot revoke another admin's sessions (D-029)", async () => {
    const svc = new SessionsService(fakePool([{ token: "t", userId: "other-admin", role: "admin" }]));
    await expect(svc.revokeSession("me", "s1")).rejects.toMatchObject({ status: 403, response: { code: "FORBIDDEN" } });
    const svc2 = new SessionsService(fakePool([{ role: "planner,admin" }]));
    await expect(svc2.revokeUserSessions("me", "other-admin")).rejects.toMatchObject({ status: 403 });
  });

  it("404 for an unknown session or user", async () => {
    const svc = new SessionsService(fakePool([]));
    await expect(svc.revokeSession("me", "nope")).rejects.toMatchObject({ status: 404, response: { code: "NOT_FOUND" } });
    await expect(svc.revokeUserSessions("me", "nope")).rejects.toMatchObject({ status: 404 });
  });
});
