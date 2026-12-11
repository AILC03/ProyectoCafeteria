export type BacklogSnapshot = {
  pending: number;
  failed: number;
  oldestDue: string | null;
};

export type WorkerTelemetryLogger = (line: string) => void;

const HEARTBEAT_INTERVAL_MS = 5 * 60000;

/**
 * Eventos JSON saneados para Railway Observability. Nunca recibe IDs, references,
 * destinatarios, payloads, tokens ni secretos: solo agregados y marcas de tiempo.
 */
export class WorkerTelemetry {
  private lastHeartbeatAt: number | undefined;

  constructor(
    private readonly log: WorkerTelemetryLogger,
    private readonly intervalMs = HEARTBEAT_INTERVAL_MS,
    private readonly monotonic: () => number = () => performance.now(),
  ) {}

  started(now: Date): void {
    this.emit({ event: 'worker_started', at: now.toISOString() });
  }

  stopped(now: Date): void {
    this.emit({ event: 'worker_stopped', at: now.toISOString() });
  }

  error(now: Date, code = 'WORKER_TICK_ERROR'): void {
    this.emit({ event: 'worker_error', at: now.toISOString(), code });
  }

  async heartbeat(now: Date, load: () => Promise<BacklogSnapshot>): Promise<void> {
    const elapsed = this.monotonic();
    if (this.lastHeartbeatAt !== undefined && elapsed - this.lastHeartbeatAt < this.intervalMs)
      return;
    this.lastHeartbeatAt = elapsed;
    try {
      const backlog = await load();
      this.emit({
        event: 'worker_heartbeat',
        at: now.toISOString(),
        pending: backlog.pending,
        failed: backlog.failed,
        oldestDue: backlog.oldestDue,
      });
    } catch {
      this.error(now, 'BACKLOG_UNAVAILABLE');
    }
  }

  private emit(event: Record<string, unknown>): void {
    this.log(JSON.stringify(event));
  }
}
