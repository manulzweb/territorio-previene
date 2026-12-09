import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileEmailTemplates, generatedSource } from "../../scripts/email-templates.lib.js";
import { RISK_LEVELS } from "../../src/messaging/risk-copy.js";
import { renderEmail, renderSms, smsSegments, toGsm7 } from "../../src/messaging/templates/renderer.js";

const vars = (over: Partial<Parameters<typeof renderEmail>[1]> = {}) => ({
  zoneName: "Ladera Norte", link: "https://previa.example.co/familia", sentAt: new Date("2026-12-09T22:00:00Z"),
  messageId: "6f1c2a90-1111-4222-8333-944455556666", simulated: true, ...over,
});

describe("email templates", () => {
  it("the committed HTML matches the MJML source (run npm run templates:build)", async () => {
    const committed = readFileSync(new URL("../../src/messaging/templates/email.generated.ts", import.meta.url), "utf8");
    expect(committed).toBe(generatedSource(await compileEmailTemplates()));
  }, 30_000);

  it.each(RISK_LEVELS)("renders the %s variant with every placeholder filled", (level) => {
    const email = renderEmail(level, vars());
    expect(email.html).not.toMatch(/\{\{\w+\}\}/);
    expect(email.html).toContain("Ladera Norte");
    expect(email.html).toContain('href="https://previa.example.co/familia"');
    expect(email.html).toContain("Ley 1581");
    expect(email.html).toContain("línea 123");
    expect(email.subject).toMatch(/^\[PRUEBA\] /);
    expect(email.text).toContain("Qué hacer ahora:");
    expect(email.html).toMatch(/9 de dic de 2026, 5:00/);
  });

  it("escapes zone names and removes the simulation notice for real providers", () => {
    const email = renderEmail("critical", vars({ zoneName: "<script>alert(1)</script>", simulated: false }));
    expect(email.html).not.toContain("<script>alert");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).not.toContain("Mensaje simulado");
    expect(email.subject).not.toContain("PRUEBA");
  });

  it("uses the level color and copy", () => {
    expect(renderEmail("critical", vars()).html).toContain("#CF1322");
    expect(renderEmail("low", vars()).html).toContain("#389E0D");
    expect(renderEmail("critical", vars()).subject).toContain("crítico");
  });

  it("rejects non-https links", () => {
    expect(() => renderEmail("low", vars({ link: "javascript:alert(1)" }))).toThrow();
    expect(() => renderEmail("low", vars({ link: "http://evil.example/familia" }))).toThrow();
  });
});

describe("SMS templates", () => {
  it.each(RISK_LEVELS)("the %s SMS fits one GSM-7 segment even with a long zone name", (level) => {
    const sms = renderSms(level, vars({ zoneName: "Asentamiento Ribera del Arroyo León Sector Alto" }));
    expect(sms.segments).toBe(1);
    expect([...sms.text].length).toBeLessThanOrEqual(160);
    expect(toGsm7(sms.text)).toBe(sms.text);
    expect(sms.text).toContain("https://previa.example.co/familia");
    expect(sms.text.startsWith("PRUEBA PrevIA:")).toBe(true);
  });

  it("keeps GSM-7 letters and strips the accents the alphabet lacks", () => {
    expect(toGsm7("Crítico ñandú café")).toBe("Critico ñandu café");
    expect(smsSegments("a".repeat(160))).toBe(1);
    expect(smsSegments("a".repeat(161))).toBe(2);
    expect(smsSegments("€".repeat(81))).toBe(2);
  });

  it("WhatsApp keeps accents", () => {
    const text = renderSms("critical", vars(), "whatsapp").text;
    expect(text).toContain("CRÍTICO");
  });
});
