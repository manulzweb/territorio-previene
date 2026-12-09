import type { EnqueueItem, JobHandler, MessageJob, MessageQueue, QueueCounts, QueueSettings } from "./message-queue.port.js";

interface Entry extends MessageJob {
  priority: number;
  attemptsMade: number;
  readyAt: number;
  seq: number;
}

/**
 * In-process queue with the same semantics as the BullMQ adapter (priority, retries with exponential backoff,
 * rate limit per minute). Used in tests and in local development when REDIS_URL is not set.
 * Jobs are lost on restart: the outbox rows stay `queued` and can be re-dispatched.
 */
export class InMemoryMessageQueue implements MessageQueue {
  readonly backend = "memory" as const;
  private pending: Entry[] = [];
  private readonly ids = new Set<string>();
  private active = 0;
  private completed = 0;
  private failed = 0;
  private sentTimes: number[] = [];
  private seq = 0;
  private handler?: JobHandler;
  private timer?: NodeJS.Timeout;
  private closed = false;

  constructor(readonly settings: QueueSettings, private readonly now: () => number = Date.now) {}

  async enqueue(jobs: ReadonlyArray<EnqueueItem>) {
    for (const { messageId, priority, jobId = messageId } of jobs) {
      if (this.ids.has(jobId)) continue;
      this.ids.add(jobId);
      this.pending.push({ messageId, priority, attemptsMade: 0, readyAt: this.now(), seq: this.seq++ });
    }
    this.schedule(0);
  }

  start(handler: JobHandler) {
    this.handler = handler;
    this.schedule(0);
  }

  async counts(): Promise<QueueCounts> {
    const now = this.now();
    const ready = this.pending.filter((e) => e.readyAt <= now);
    return {
      waiting: ready.filter((e) => e.priority === 0).length,
      prioritized: ready.filter((e) => e.priority > 0).length,
      active: this.active,
      delayed: this.pending.length - ready.length,
      completed: this.completed,
      failed: this.failed,
    };
  }

  /** Resolves when nothing is pending or running (tests). */
  async drain(timeoutMs = 10_000) {
    const until = Date.now() + timeoutMs;
    while (this.pending.length || this.active) {
      if (Date.now() > until) throw new Error("Queue did not drain in time");
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }

  async close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(delay: number) {
    if (this.closed || !this.handler) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.pump(), delay);
  }

  private pump() {
    if (this.closed || !this.handler) return;
    const now = this.now();
    this.sentTimes = this.sentTimes.filter((t) => t > now - 60_000);
    while (this.active < this.settings.concurrency) {
      if (this.sentTimes.length >= this.settings.ratePerMinute) {
        this.schedule(this.sentTimes[0] + 60_000 - now);
        return;
      }
      const ready = this.pending.filter((e) => e.readyAt <= now)
        .sort((a, b) => (a.priority || Infinity) - (b.priority || Infinity) || a.seq - b.seq);
      const next = ready[0];
      if (!next) break;
      this.pending.splice(this.pending.indexOf(next), 1);
      this.sentTimes.push(now);
      void this.run(next);
    }
    if (this.pending.length) {
      const wait = Math.max(0, Math.min(...this.pending.map((e) => e.readyAt)) - now);
      this.schedule(wait || 1);
    }
  }

  private async run(entry: Entry) {
    this.active++;
    const number = entry.attemptsMade + 1;
    try {
      await this.handler!({ messageId: entry.messageId }, { number, final: number >= this.settings.attempts });
      this.completed++;
    } catch {
      entry.attemptsMade = number;
      if (number < this.settings.attempts) {
        entry.readyAt = this.now() + this.settings.backoffMs * 2 ** (number - 1);
        this.pending.push(entry);
      } else {
        this.failed++;
      }
    } finally {
      this.active--;
      this.schedule(0);
    }
  }
}
