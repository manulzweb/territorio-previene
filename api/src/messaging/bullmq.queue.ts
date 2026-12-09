import { Queue, Worker } from "bullmq";
import { type EnqueueItem, type JobHandler, type MessageJob, type MessageQueue, QUEUE_NAME, type QueueCounts,
  type QueueSettings } from "./message-queue.port.js";

/** Parses REDIS_URL (redis://:password@host:port/db) into ioredis options BullMQ accepts. */
export function redisConnection(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0,
    tls: parsed.protocol === "rediss:" ? {} : undefined,
    // BullMQ workers block on Redis: they must never give up on a request.
    maxRetriesPerRequest: null,
  };
}

export class BullMqMessageQueue implements MessageQueue {
  readonly backend = "bullmq" as const;
  private readonly queue: Queue<MessageJob>;
  private worker?: Worker<MessageJob>;

  constructor(private readonly redisUrl: string, readonly settings: QueueSettings, private readonly name = QUEUE_NAME) {
    this.queue = new Queue<MessageJob>(name, {
      connection: redisConnection(redisUrl),
      defaultJobOptions: {
        attempts: settings.attempts,
        backoff: { type: "exponential", delay: settings.backoffMs },
        // Keep a bounded history in Redis; PostgreSQL is the durable record.
        removeOnComplete: { count: 1000, age: 24 * 3600 },
        removeOnFail: { count: 5000, age: 7 * 24 * 3600 },
      },
    });
    this.queue.on("error", (error) => console.error("[queue] error:", error.message));
  }

  async enqueue(jobs: ReadonlyArray<EnqueueItem>) {
    if (!jobs.length) return;
    // jobId = message id: enqueuing the same message twice is a no-op (idempotent dispatch).
    await this.queue.addBulk(jobs.map(({ messageId, priority, jobId }) => ({
      name: "send", data: { messageId }, opts: { jobId: jobId ?? messageId, priority },
    })));
  }

  start(handler: JobHandler) {
    if (this.worker) return;
    this.worker = new Worker<MessageJob>(this.name, async (job) => {
      const number = job.attemptsMade + 1;
      await handler(job.data, { number, final: number >= (job.opts.attempts ?? 1) });
    }, {
      connection: redisConnection(this.redisUrl),
      concurrency: this.settings.concurrency,
      limiter: { max: this.settings.ratePerMinute, duration: 60_000 },
    });
    this.worker.on("error", (error) => console.error("[queue] worker error:", error.message));
  }

  async counts(): Promise<QueueCounts> {
    const c = await this.queue.getJobCounts("waiting", "prioritized", "active", "delayed", "completed", "failed");
    return {
      waiting: c.waiting ?? 0, prioritized: c.prioritized ?? 0, active: c.active ?? 0,
      delayed: c.delayed ?? 0, completed: c.completed ?? 0, failed: c.failed ?? 0,
    };
  }

  async close() {
    await this.worker?.close();
    await this.queue.close();
  }
}
