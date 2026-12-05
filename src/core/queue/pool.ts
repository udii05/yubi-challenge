export class QueueFullError extends Error {
  readonly code = "QUEUE_FULL";
  constructor(message = "Audit queue is full; retry with backoff.") {
    super(message);
    this.name = "QueueFullError";
  }
}

export interface PoolMetrics {
  concurrency: number;
  capacity: number;
  active: number;
  queued: number;
  completed: number;
  rejected: number;
  dropped: number;
  peakQueue: number;
}

interface Job<T> {
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

/**
 * Bounded async pool. Overflow rejects with QueueFullError instead of dropping
 * work; this is invariant I9. Production maps the same contract onto SQS/Kafka
 * with a durable dead-letter queue.
 */
export class AsyncPool {
  private active = 0;
  private completed = 0;
  private rejected = 0;
  private peakQueue = 0;
  private readonly queue: Job<unknown>[] = [];
  private readonly waiters: (() => void)[] = [];

  constructor(
    private readonly concurrency = 8,
    private readonly capacity = 10_000,
  ) {
    if (concurrency < 1) throw new Error("concurrency must be >= 1");
    if (capacity < 0) throw new Error("capacity must be >= 0");
  }

  submit<T>(run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (this.active < this.concurrency && this.queue.length === 0) {
        this.active += 1;
        void this.execute({ run, resolve: resolve as (value: unknown) => void, reject });
        return;
      }
      if (this.queue.length >= this.capacity) {
        this.rejected += 1;
        reject(new QueueFullError());
        return;
      }
      this.queue.push({ run, resolve: resolve as (value: unknown) => void, reject });
      this.peakQueue = Math.max(this.peakQueue, this.queue.length);
    });
  }

  private async execute(job: Job<unknown>): Promise<void> {
    try {
      job.resolve(await job.run());
    } catch (error) {
      job.reject(error);
    } finally {
      this.active -= 1;
      this.completed += 1;
      this.pump();
    }
  }

  private pump(): void {
    while (this.active < this.concurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) break;
      this.active += 1;
      void this.execute(next);
    }
    if (this.active === 0 && this.queue.length === 0) {
      const waiters = this.waiters.splice(0);
      for (const resolve of waiters) resolve();
    }
  }

  async drain(): Promise<void> {
    if (this.active === 0 && this.queue.length === 0) return;
    await new Promise<void>((resolve) => this.waiters.push(resolve));
  }

  metrics(): PoolMetrics {
    return {
      concurrency: this.concurrency,
      capacity: this.capacity,
      active: this.active,
      queued: this.queue.length,
      completed: this.completed,
      rejected: this.rejected,
      dropped: 0,
      peakQueue: this.peakQueue,
    };
  }
}
