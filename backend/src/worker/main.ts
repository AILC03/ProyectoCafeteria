import { setTimeout } from 'node:timers/promises';
import { parseEnvironment } from '../config/env.js';
import { createDatabase } from '../config/database.js';
import { mailConfiguration } from '../config/completion.js';
import { WorkerLoop, workerPolling } from './backoff.js';
import { WorkerRepository } from './worker.repository.js';
import { WorkerService, type MailTransport } from './worker.service.js';
import { LocalSmtpTransport } from './mail.transport.js';
import { BrevoTransport } from './brevo.transport.js';
import { StripeRepository } from '../modules/payments/stripe.repository.js';
import { StripeService } from '../modules/payments/stripe.service.js';
import { ticketCipherConfiguration } from '../modules/tickets/tickets.cipher.js';

async function main() {
  const env = parseEnvironment(process.env);
  if (env.NODE_ENV === 'production')
    throw new Error('Worker FIN-01 requiere revisión operativa antes de producción');
  const db = createDatabase(env.DATABASE_URL, env.WORKER_DATABASE_POOL_MAX);
  let closing = false;
  process.once('SIGINT', () => {
    closing = true;
  });
  process.once('SIGTERM', () => {
    closing = true;
  });
  const config = mailConfiguration(process.env, env.PUBLIC_FRONTEND_ORIGIN ?? env.FRONTEND_ORIGIN);
  const from = process.env.MAIL_FROM?.trim();
  let transport: MailTransport | undefined;
  if (from && process.env.BREVO_API_KEY)
    transport = new BrevoTransport(
      process.env.BREVO_API_KEY,
      from,
      process.env.MAIL_FROM_NAME?.trim() || "Coffee's POS",
    );
  else if (from && process.env.SMTP_LOCAL_PORT)
    transport = new LocalSmtpTransport(Number(process.env.SMTP_LOCAL_PORT), from);
  if (config && !transport)
    throw new Error('Correo configurado sin transporte: define BREVO_API_KEY o SMTP_LOCAL_PORT.');
  const mail = config && transport ? { cipher: config.cipher, transport } : undefined;
  // Sin configuración ni autorización de proveedor real: falla cerrado.
  const stripe = new StripeService(
    new StripeRepository(db),
    undefined,
    ticketCipherConfiguration(process.env),
  );
  const worker = new WorkerService(
    new WorkerRepository(db),
    stripe.provider ? stripe.handlers() : {},
    mail,
  );
  try {
    await db.$connect();
    const loop = new WorkerLoop(
      () => worker.tick(),
      workerPolling(env),
      async (ms) => {
        await setTimeout(ms);
      },
      Math.random,
      () => {
        // Evento saneado: nunca incluir error, query, payload ni credenciales.
        process.stderr.write('worker_tick_error\n');
      },
    );
    await loop.run(() => closing);
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  process.stderr.write('worker_failed_check_local_configuration\n');
  process.exitCode = 1;
});
