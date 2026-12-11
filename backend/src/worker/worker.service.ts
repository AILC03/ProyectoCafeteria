import { z } from 'zod';
import type { PayloadCipher } from './payload-cipher.js';
import type { WorkerTelemetry } from './telemetry.js';
import { WorkerRepository } from './worker.repository.js';

export interface MailTransport {
  send(message: { to: string; subject: string; text: string; messageId: string }): Promise<void>;
}
export type JobHandler = (reference: string) => Promise<void>;
export type ImageCleanupScanner = { enqueue(now: Date): Promise<unknown> };
const IMAGE_SCAN_INTERVAL_MS = 15 * 60000;
export class WorkerService {
  private lastImageScanAt = 0;
  constructor(
    readonly repository: WorkerRepository,
    readonly handlers: Record<string, JobHandler>,
    readonly mail?: { cipher: PayloadCipher; transport: MailTransport },
    readonly now: () => Date = () => new Date(),
    readonly imageCleanup?: ImageCleanupScanner,
    readonly telemetry?: WorkerTelemetry,
  ) {}
  async tick(): Promise<boolean> {
    let didWork = false;
    const now = this.now();
    await this.repository.maintenance(now);
    if (this.imageCleanup && now.getTime() - this.lastImageScanAt >= IMAGE_SCAN_INTERVAL_MS) {
      await this.imageCleanup.enqueue(now);
      this.lastImageScanAt = now.getTime();
    }
    for (const outbox of [false, true]) {
      if (outbox && !this.mail) continue;
      const work = await this.repository.claim(
        outbox,
        this.now(),
        60000,
        outbox ? ['EMAIL'] : Object.keys(this.handlers),
      );
      if (!work) continue;
      didWork = true;
      try {
        if (outbox) {
          if (work.expiresAt && work.expiresAt <= this.now()) {
            await this.repository.finish(work, true, true, this.now());
            continue;
          }
          if (!this.mail || !work.encryptedPayload || !work.keyVersion || work.type !== 'EMAIL')
            throw new Error('MAIL_UNAVAILABLE');
          const value = z
            .object({
              to: z.string().email(),
              subject: z.string().max(200),
              text: z.string().max(8000),
            })
            .strict()
            .parse(this.mail.cipher.open(work.encryptedPayload, work.reference, work.keyVersion));
          // SMTP no garantiza exactly-once; Message-ID estable facilita deduplicación.
          await this.mail.transport.send({
            ...value,
            messageId: `<outbox-${work.id}@cafeteria.local>`,
          });
        } else {
          const handler = this.handlers[work.type];
          if (!handler) throw new Error('UNKNOWN_JOB');
          await handler(work.reference);
        }
        await this.repository.finish(work, outbox, true, this.now());
      } catch {
        // No almacenar mensajes externos: pueden contener tokens/credenciales.
        await this.repository.finish(work, outbox, false, this.now());
      }
    }
    await this.telemetry?.heartbeat(this.now(), () => this.repository.backlog());
    return didWork;
  }
}
