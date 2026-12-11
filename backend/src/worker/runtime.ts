import { mailConfiguration } from '../config/completion.js';
import type { PayloadCipher } from './payload-cipher.js';
import { BrevoTransport } from './brevo.transport.js';
import { LocalSmtpTransport } from './mail.transport.js';
import { WorkerLoop, type WorkerPolling } from './backoff.js';
import type { MailTransport } from './worker.service.js';

export type WorkerMail = {
  cipher: PayloadCipher;
  transport: MailTransport;
};

export type Sleeper = {
  sleep(ms: number): Promise<void>;
  wake(): void;
};

export function createSleeper(): Sleeper {
  let timer: NodeJS.Timeout | undefined;
  let wake: (() => void) | undefined;
  return {
    sleep(ms) {
      return new Promise<void>((resolve) => {
        const done = () => {
          if (timer) clearTimeout(timer);
          timer = undefined;
          wake = undefined;
          resolve();
        };
        wake = done;
        timer = setTimeout(done, ms);
      });
    },
    wake() {
      wake?.();
    },
  };
}

/**
 * Configuración de correo por capability. En producción exige Brevo y prohíbe
 * SMTP local; en desarrollo permite el buzón local. Sin configuración de correo
 * devuelve undefined, pero una configuración parcial falla cerrada.
 */
export function workerMail(
  env: { NODE_ENV: string; FRONTEND_ORIGIN: string; PUBLIC_FRONTEND_ORIGIN?: string },
  raw: Record<string, string | undefined>,
): WorkerMail | undefined {
  const from = raw.MAIL_FROM?.trim();
  const brevo = raw.BREVO_API_KEY?.trim();
  const smtp = raw.SMTP_LOCAL_PORT?.trim();
  const production = env.NODE_ENV === 'production';

  if (production && smtp) throw new Error('SMTP local no permitido en producción.');
  if (production && (!from || !brevo))
    throw new Error('Producción requiere MAIL_FROM y BREVO_API_KEY.');

  const config = mailConfiguration(raw, env.PUBLIC_FRONTEND_ORIGIN ?? env.FRONTEND_ORIGIN);
  if (production && !config)
    throw new Error('Producción requiere OUTBOX_ENCRYPTION_KEY para correo.');

  let transport: MailTransport | undefined;
  if (from && brevo)
    transport = new BrevoTransport(brevo, from, raw.MAIL_FROM_NAME?.trim() || "Coffee's POS");
  else if (from && smtp) transport = new LocalSmtpTransport(Number(smtp), from);

  if (config && !transport)
    throw new Error('Correo configurado sin transporte: define BREVO_API_KEY o SMTP_LOCAL_PORT.');
  return config && transport ? { cipher: config.cipher, transport } : undefined;
}

export type WorkerRuntimeOptions = {
  polling: WorkerPolling;
  tick(): Promise<boolean>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  sleeper?: Sleeper;
  onError?(error: unknown): void;
};

export class WorkerRuntime {
  private closing = false;
  private readonly sleeper: Sleeper;

  constructor(private readonly options: WorkerRuntimeOptions) {
    this.sleeper = options.sleeper ?? createSleeper();
  }

  stop(): void {
    this.closing = true;
    this.sleeper.wake();
  }

  async start(): Promise<void> {
    try {
      await this.options.connect();
      const loop = new WorkerLoop(
        () => this.options.tick(),
        this.options.polling,
        (ms) => this.sleeper.sleep(ms),
        Math.random,
        this.options.onError,
      );
      await loop.run(() => this.closing);
    } finally {
      await this.options.disconnect();
    }
  }
}
