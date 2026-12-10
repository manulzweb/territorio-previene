import { describe, expect, it, vi } from "vitest";
import { AiService } from "../../src/ai/ai.service.js";
import { HttpQvacClient, qvacConfigFromEnv, stripThinking, type ChatMessage, type ChatResult, type QvacClient } from "../../src/ai/qvac.client.js";
import { PlanService } from "../../src/plan/plan.service.js";
import type { RiskPort } from "../../src/plan/risk.port.js";
import { CRITICAL, HIGH, edition, property } from "../plan/fixtures.js";

const plan = new PlanService({ publishedEdition: async () => edition([property("A", "ZA", CRITICAL), property("B", "ZA", HIGH), property("C", "ZB", HIGH)]) } satisfies RiskPort);

function fake(script: ChatResult[]): QvacClient & { calls: ChatMessage[][] } {
  const calls: ChatMessage[][] = [];
  return {
    configured: true, model: "qwen4-mtp", calls,
    async chat(messages) { calls.push(structuredClone(messages)); return script.shift() ?? { content: "fin", toolCalls: [], model: "qwen4-mtp" }; },
  };
}
const text = (content: string): ChatResult => ({ content, toolCalls: [], model: "qwen4-mtp" });
const call = (name: string, args: object): ChatResult => ({ content: "", model: "qwen4-mtp", toolCalls: [{ id: "t1", type: "function", function: { name, arguments: JSON.stringify(args) } }] });

describe("qvacConfigFromEnv", () => {
  it("is null without URL and key", () => expect(qvacConfigFromEnv({})).toBeNull());
  it("accepts a local/hackathon server", () => {
    expect(qvacConfigFromEnv({ QVAC_BASE_URL: "http://64.226.114.64/v1/", QVAC_API_KEY: "k" })).toMatchObject({ baseUrl: "http://64.226.114.64/v1", model: "qwen4-mtp" });
  });
  it.each(["https://api.openai.com/v1", "https://api.anthropic.com", "https://openrouter.ai/api/v1"])("rejects cloud inference host %s", (u) => {
    expect(() => qvacConfigFromEnv({ QVAC_BASE_URL: u, QVAC_API_KEY: "k" })).toThrow(/local/);
  });
});

describe("HttpQvacClient", () => {
  it("posts OpenAI-style with bearer token and strips <think>", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ model: "m", choices: [{ message: { content: "<think>x</think>Hola" } }] })));
    const c = new HttpQvacClient({ baseUrl: "http://h/v1", apiKey: "secret", model: "m", timeoutMs: 1000 }, f as unknown as typeof fetch);
    expect((await c.chat([{ role: "user", content: "hi" }])).content).toBe("Hola");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://h/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });
  it("maps network and HTTP failures to QvacUnavailableError", async () => {
    const bad = new HttpQvacClient({ baseUrl: "http://h", apiKey: "k", model: "m", timeoutMs: 10 }, (async () => new Response("", { status: 401 })) as unknown as typeof fetch);
    await expect(bad.chat([])).rejects.toThrow(/401/);
  });
  it("stripThinking keeps plain text", () => expect(stripThinking("hola")).toBe("hola"));
});

describe("AiService", () => {
  it("answers 503 AI_NOT_CONFIGURED without credentials (no cloud fallback)", async () => {
    const svc = new AiService(plan, new HttpQvacClient(null));
    const err = await svc.ask("¿Qué zona es prioritaria?").catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 503 });
    expect((err as { getResponse: () => unknown }).getResponse()).toMatchObject({ code: "AI_NOT_CONFIGURED" });
  });
  it("runs the tool-calling loop against plan data and reports the tools used", async () => {
    const q = fake([call("get_zone_plan", { zone_id: "za" }), text("ZA tiene 1 crítico.")]);
    const out = await new AiService(plan, q).ask("¿Cómo va ZA?");
    expect(out).toMatchObject({ text: "ZA tiene 1 crítico.", toolsUsed: ["get_zone_plan"], provenance: "local_inference" });
    const toolMsg = q.calls[1]!.find((m) => m.role === "tool") as { content: string };
    expect(JSON.parse(toolMsg.content)).toMatchObject({ zona: "ZA", inmuebles: 2, criticos_antes: 1 });
  });
  it("sends aggregates only in a zone brief (no property ids)", async () => {
    const q = fake([text("Borrador")]);
    await new AiService(plan, q).brief("ZA", "notice");
    const prompt = JSON.stringify(q.calls[0]);
    expect(prompt).toContain("ZA");
    expect(prompt).not.toMatch(/"A"|propertyId|INM-/);
  });
  it("validates kind and question", async () => {
    const svc = new AiService(plan, fake([]));
    await expect(svc.brief("ZA", "otro")).rejects.toMatchObject({ status: 400 });
    await expect(svc.ask("")).rejects.toMatchObject({ status: 400 });
  });
  it("maps an unreachable server to 502 AI_UNAVAILABLE", async () => {
    const down = new HttpQvacClient({ baseUrl: "http://h", apiKey: "k", model: "m", timeoutMs: 10 }, (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch);
    await expect(new AiService(plan, down).ask("hola mundo")).rejects.toMatchObject({ status: 502 });
  });
});
