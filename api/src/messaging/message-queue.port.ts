export const MESSAGE_QUEUE = Symbol("MESSAGE_QUEUE");
export const QUEUE_NAME = "outbound-messages";

export interface MessageJob {
  messageId: string;
}

export interface EnqueueItem extends MessageJob {
  /** 1 = highest. */
  priority: number;
  /** Defaults to the message id, which makes enqueuing idempotent. */
  jobId?: string;
}

export interface QueueSettings {
  /** Attempts per message, the first one included. */
  attempts: number;
  /** First retry delay in ms; it doubles on each retry (exponential backoff). */
  backoffMs: number;
  /** Messages per minute the worker may hand to providers. */
  ratePerMinute: number;
  concurrency: number;
}

export interface QueueCounts {
  waiting: number;
  prioritized: number;
  active: number;
  delayed: number;
  completed: number;
  failed: number;
}

/** What the worker calls for each job. Throwing makes the queue retry with backoff until attempts run out. */
export type JobHandler = (job: MessageJob, attempt: { number: number; final: boolean }) => Promise<void>;

export interface MessageQueue {
  readonly backend: "bullmq" | "memory";
  readonly settings: QueueSettings;
  enqueue(jobs: ReadonlyArray<EnqueueItem>): Promise<void>;
  start(handler: JobHandler): void;
  counts(): Promise<QueueCounts>;
  close(): Promise<void>;
}

export function queueSettingsFromEnv(env: NodeJS.ProcessEnv): QueueSettings {
  const int = (name: string, fallback: number, min: number, max: number) => {
    const value = Number.parseInt(env[name] ?? "", 10);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  };
  return {
    attempts: int("MESSAGE_MAX_ATTEMPTS", 5, 1, 10),
    backoffMs: int("MESSAGE_BACKOFF_MS", 2000, 100, 600_000),
    ratePerMinute: int("MESSAGE_RATE_PER_MINUTE", 60, 1, 10_000),
    concurrency: int("MESSAGE_WORKER_CONCURRENCY", 5, 1, 50),
  };
}
