import { describe, expect, it } from 'vitest';
import { BrevoTransport } from '../src/worker/brevo.transport.js';
import { LocalSmtpTransport } from '../src/worker/mail.transport.js';
import { createSleeper, WorkerRuntime, workerMail } from '../src/worker/runtime.js';

const origin = 'http://localhost:5173';
const outboxKey = 'a'.repeat(64);
const production = { NODE_ENV: 'production', FRONTEND_ORIGIN: origin } as const;
const development = { NODE_ENV: 'development', FRONTEND_ORIGIN: origin } as const;
const baseMail = {
  OUTBOX_ENCRYPTION_KEY: outboxKey,
  OUTBOX_KEY_VERSION: 'v1',
  MAIL_FROM: 'qa@example.test',
  BREVO_API_KEY: 'brevo-test-key',
};

describe('runtime production-mode del worker', () => {
  it('prohíbe SMTP local en producción', () => {
    expect(() =>
      workerMail(production, { SMTP_LOCAL_PORT: '1025', MAIL_FROM: 'qa@example.test' }),
    ).toThrow('SMTP local no permitido');
  });

  it('exige Brevo en producción y falla cerrado con configuración parcial', () => {
    expect(() => workerMail(production, { MAIL_FROM: 'qa@example.test' })).toThrow(
      'MAIL_FROM y BREVO_API_KEY',
    );
    expect(() =>
      workerMail(production, { MAIL_FROM: 'qa@example.test', BREVO_API_KEY: 'brevo-test-key' }),
    ).toThrow('OUTBOX_ENCRYPTION_KEY');
  });

  it('acepta configuración completa de producción con transporte Brevo', () => {
    const mail = workerMail(production, baseMail);
    expect(mail?.transport).toBeInstanceOf(BrevoTransport);
    expect(mail?.cipher).toBeDefined();
  });

  it('en desarrollo permite SMTP local y no arranca sin transporte', () => {
    const local = workerMail(development, {
      OUTBOX_ENCRYPTION_KEY: outboxKey,
      MAIL_FROM: 'qa@example.test',
      SMTP_LOCAL_PORT: '1025',
    });
    expect(local?.transport).toBeInstanceOf(LocalSmtpTransport);
    expect(() =>
      workerMail(development, { OUTBOX_ENCRYPTION_KEY: outboxKey, MAIL_FROM: 'qa@example.test' }),
    ).toThrow('sin transporte');
    expect(workerMail(development, {})).toBeUndefined();
  });

  it('wake interrumpe la espera sin agotar el backoff', async () => {
    const sleeper = createSleeper();
    const pending = sleeper.sleep(15000);
    sleeper.wake();
    await expect(pending).resolves.toBeUndefined();
    await expect(sleeper.sleep(1)).resolves.toBeUndefined();
  });

  it('SIGTERM lógico termina el loop y desconecta la base', async () => {
    let connected = 0;
    let disconnected = 0;
    const runtime = new WorkerRuntime({
      polling: { minMs: 1000, maxMs: 15000 },
      tick: async () => {
        runtime.stop();
        return false;
      },
      connect: async () => {
        connected += 1;
      },
      disconnect: async () => {
        disconnected += 1;
      },
    });

    await runtime.start();

    expect(connected).toBe(1);
    expect(disconnected).toBe(1);
  });

  it('un stop durante la espera no deja el proceso bloqueado', async () => {
    let disconnected = 0;
    const runtime = new WorkerRuntime({
      polling: { minMs: 15000, maxMs: 15000 },
      tick: async () => false,
      connect: async () => undefined,
      disconnect: async () => {
        disconnected += 1;
      },
    });
    const running = runtime.start();
    await new Promise((resolve) => setTimeout(resolve, 10));
    runtime.stop();
    await expect(running).resolves.toBeUndefined();
    expect(disconnected).toBe(1);
  });
});
