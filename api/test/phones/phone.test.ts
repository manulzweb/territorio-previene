import { describe, expect, it } from "vitest";
import { decryptPhone, encryptPhone, hashPhone, maskPhone, normalizeColombianMobile } from "../../src/phones/phone.js";

describe("normalizeColombianMobile", () => {
  it.each([
    ["300 123 4567", "+573001234567"], ["3001234567", "+573001234567"], ["+57 300-123-4567", "+573001234567"],
    ["573001234567", "+573001234567"], ["0057 (300) 123 4567", "+573001234567"], ["+573211234567", "+573211234567"],
  ])("accepts %s", (input, expected) => expect(normalizeColombianMobile(input)).toBe(expected));

  it.each(["", "123", "6012345678", "+14155238886", "30012345", "300123456789", "abc", "300 123 4567; DROP", null, 3001234567])(
    "rejects %s", (input) => expect(normalizeColombianMobile(input)).toBeNull());
});

describe("phone storage helpers", () => {
  it("masks all but the last four digits", () => expect(maskPhone("+573001234567")).toBe("+57 *** *** 4567"));

  it("encrypts with a random IV and round-trips; the ciphertext never contains the number", () => {
    const a = encryptPhone("+573001234567");
    expect(a).not.toContain("3001234567");
    expect(encryptPhone("+573001234567")).not.toBe(a);
    expect(decryptPhone(a)).toBe("+573001234567");
  });

  it("rejects tampered ciphertext and a different key", () => {
    const c = encryptPhone("+573001234567");
    expect(() => decryptPhone(c.slice(0, -2) + "AA")).toThrow();
    expect(() => decryptPhone(c, { PHONE_ENCRYPTION_KEY: "another" })).toThrow();
  });

  it("hashes deterministically with a key", () => {
    expect(hashPhone("+573001234567")).toBe(hashPhone("+573001234567"));
    expect(hashPhone("+573001234567")).not.toBe(hashPhone("+573001234568"));
    expect(hashPhone("+573001234567", { PHONE_ENCRYPTION_KEY: "x" })).not.toBe(hashPhone("+573001234567"));
  });

  it("refuses to run without a key in production", () => {
    expect(() => encryptPhone("+573001234567", { APP_MODE: "production" })).toThrow(/PHONE_ENCRYPTION_KEY/);
  });
});
