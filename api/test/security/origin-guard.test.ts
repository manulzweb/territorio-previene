import { describe, expect, it, vi } from "vitest";
import { originGuard } from "../../src/security/origin-guard.js";

type Headers = Record<string, string>;

function run(method: string, headers: Headers) {
  const res = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json: vi.fn() };
  const next = vi.fn();
  originGuard(["http://localhost:3021"])({ method, headers } as never, res as never, next);
  return { status: next.mock.calls.length ? 200 : res.statusCode };
}

describe("originGuard (CSRF)", () => {
  it("lets safe methods through", () => {
    expect(run("GET", { origin: "https://evil.example" }).status).toBe(200);
  });
  it("accepts JSON from a trusted origin", () => {
    expect(run("POST", { origin: "http://localhost:3021", "content-type": "application/json", "content-length": "2" }).status).toBe(200);
  });
  it("rejects an untrusted origin", () => {
    expect(run("POST", { origin: "https://evil.example", "content-type": "application/json", "content-length": "2" }).status).toBe(403);
  });
  it("rejects a cross-site request without Origin", () => {
    expect(run("POST", { "sec-fetch-site": "cross-site" }).status).toBe(403);
  });
  it("rejects form-encoded bodies", () => {
    expect(run("POST", { origin: "http://localhost:3021", "content-type": "application/x-www-form-urlencoded", "content-length": "5" }).status).toBe(415);
    expect(run("POST", { origin: "http://localhost:3021", "content-type": "text/plain", "content-length": "5" }).status).toBe(415);
  });
  it("accepts multipart uploads and empty POSTs", () => {
    expect(run("POST", { origin: "http://localhost:3021", "content-type": "multipart/form-data; boundary=x", "content-length": "10" }).status).toBe(200);
    expect(run("POST", { origin: "http://localhost:3021" }).status).toBe(200);
  });
  it("lets non-browser clients without Origin through", () => {
    expect(run("POST", { "content-type": "application/json", "content-length": "2" }).status).toBe(200);
  });
});
