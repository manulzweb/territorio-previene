import { describe, expect, it } from "vitest";
import { RateLimiter } from "../../src/security/rate-limit.js";
import { publicConsultationUrl } from "../../src/reports/zone-report.pdf.js";

describe("RateLimiter", () => {
  it("allows the budget, rejects the excess with 429 RATE_LIMITED and refills after the window", () => {
    let now = 0;
    const limiter = new RateLimiter(3, 1000, () => now);
    limiter.consume("a", 2);
    limiter.consume("a");
    expect(() => limiter.consume("a")).toThrowError(expect.objectContaining({ status: 429 }));
    limiter.consume("b"); // other keys are independent
    now = 1001;
    limiter.consume("a", 3);
  });

  it("does not spend budget on a request that would exceed it", () => {
    const limiter = new RateLimiter(5, 1000, () => 0);
    expect(() => limiter.consume("a", 6)).toThrow();
    limiter.consume("a", 5);
  });
});

describe("report QR target", () => {
  it("links to the public page of the zone and never carries personal data", () => {
    process.env.PUBLIC_APP_URL = "https://previa.example/";
    expect(publicConsultationUrl("ZI-04")).toBe("https://previa.example/public?zone=ZI-04");
    expect(publicConsultationUrl()).toBe("https://previa.example/public");
  });
});
