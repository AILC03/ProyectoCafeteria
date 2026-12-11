export type WorkerPolling = {
  minMs: number;
  maxMs: number;
};

export type Sleep = (ms: number) => Promise<void>;

export function workerPolling(env: {
  WORKER_POLL_MIN_MS: number;
  WORKER_POLL_MAX_MS: number;
}): WorkerPolling {
  return { minMs: env.WORKER_POLL_MIN_MS, maxMs: env.WORKER_POLL_MAX_MS };
}

/**
 * Progressive idle backoff bounded to [minMs, maxMs]. Work resets to minMs.
 * Jitter only grows the delay and can never exceed maxMs.
 */
export function nextWorkerDelay(
  currentMs: number,
  polling: WorkerPolling,
  didWork: boolean,
  random: () => number = Math.random,
): number {
  if (didWork) return polling.minMs;
  const base = Math.min(polling.maxMs, Math.max(polling.minMs, Math.round(currentMs * 2)));
  const jitter = Math.floor(random() * 0.2 * (polling.maxMs - base));
  return Math.min(polling.maxMs, base + jitter);
}

export class WorkerLoop {
  private delayMs = 0;

  constructor(
    readonly tick: () => Promise<boolean>,
    readonly polling: WorkerPolling,
    readonly sleep: Sleep,
    readonly random: () => number = Math.random,
    readonly onError: (error: unknown) => void = () => undefined,
  ) {}

  get currentDelayMs(): number {
    return this.delayMs;
  }

  async run(shouldStop: () => boolean): Promise<void> {
    while (!shouldStop()) {
      let didWork = false;
      try {
        didWork = await this.tick();
      } catch (error) {
        // Un fallo transitorio de DB no debe provocar busy loop.
        this.onError(error);
      }
      if (shouldStop()) break;
      this.delayMs = nextWorkerDelay(this.delayMs, this.polling, didWork, this.random);
      await this.sleep(this.delayMs);
    }
  }
}
