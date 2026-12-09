import { describe, expect, it } from "vitest";
import { csvCell } from "../../src/plan/csv.js";

describe("csvCell (formula injection, AUDIT-2026-12-09 M-07)", () => {
  it.each(["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\tx", "\rx"])("prefixes an apostrophe to %j", (v) => {
    expect(csvCell(v).replace(/^"|"$/g, "").startsWith("'")).toBe(true);
  });
  it("leaves plain text and numbers untouched, including negative numbers", () => {
    expect(csvCell("ZI-01")).toBe("ZI-01");
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(12.5)).toBe("12.5");
  });
  it("quotes commas, quotes and line breaks (RFC 4180)", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=a,b")).toBe("\"'=a,b\"");
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
});
