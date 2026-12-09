import { describe, expect, it } from "vitest";
import { InMemoryMessageQueue } from "../../src/messaging/memory.queue.js";
import { queueSettingsFromEnv } from "../../src/messaging/message-queue.port.js";

const settings = { attempts: 3, backoffMs: 10, ratePerMinute: 1000, concurrency: 1 };

describe("in-memory message queue", () => {
  it("processes critical (priority 1) before lower levels", async () => {
    const queue = new InMemoryMessageQueue(settings);
    const order: string[] = [];
    await queue.enqueue([
      { messageId: "low", priority: 4 }, { messageId: "critical", priority: 1 }, { messageId: "high", priority: 2 },
    ]);
    queue.start(async (job) => { order.push(job.messageId); });
    await queue.drain();
    expect(order).toEqual(["critical", "high", "low"]);
  });

  it("retries with backoff and stops after the last attempt", async () => {
    const queue = new InMemoryMessageQueue(settings);
    const attempts: Array<{ number: number; final: boolean; at: number }> = [];
    queue.start(async (_job, attempt) => { attempts.push({ ...attempt, at: Date.now() }); throw new Error("down"); });
    await queue.enqueue([{ messageId: "m", priority: 1 }]);
    await queue.drain();
    expect(attempts.map((a) => [a.number, a.final])).toEqual([[1, false], [2, false], [3, true]]);
    expect(attempts[2].at - attempts[1].at).toBeGreaterThanOrEqual(18); // 10 ms, then 20 ms
    expect((await queue.counts()).failed).toBe(1);
  });

  it("is idempotent per job id and accepts an explicit retry id", async () => {
    const queue = new InMemoryMessageQueue(settings);
    const seen: string[] = [];
    queue.start(async (job) => { seen.push(job.messageId); });
    await queue.enqueue([{ messageId: "m", priority: 1 }, { messageId: "m", priority: 1 }]);
    await queue.drain();
    await queue.enqueue([{ messageId: "m", priority: 1, jobId: "m:retry:1" }]);
    await queue.drain();
    expect(seen).toEqual(["m", "m"]);
  });

  it("holds jobs beyond the per-minute rate limit", async () => {
    let now = 0;
    const queue = new InMemoryMessageQueue({ ...settings, ratePerMinute: 2, concurrency: 5 }, () => now);
    const seen: string[] = [];
    queue.start(async (job) => { seen.push(job.messageId); });
    await queue.enqueue(["a", "b", "c"].map((messageId) => ({ messageId, priority: 1 })));
    await new Promise((r) => setTimeout(r, 30));
    expect(seen).toEqual(["a", "b"]);
    expect((await queue.counts()).prioritized).toBe(1);
    now = 60_001;
    await queue.enqueue([]);
    await queue.enqueue([{ messageId: "d", priority: 1 }]);
    await queue.drain();
    expect(seen).toEqual(["a", "b", "c", "d"]);
    await queue.close();
  });

  it("reads and clamps settings from the environment", () => {
    expect(queueSettingsFromEnv({})).toEqual({ attempts: 5, backoffMs: 2000, ratePerMinute: 60, concurrency: 5 });
    expect(queueSettingsFromEnv({ MESSAGE_MAX_ATTEMPTS: "99", MESSAGE_RATE_PER_MINUTE: "0" }))
      .toMatchObject({ attempts: 10, ratePerMinute: 1 });
  });
});
