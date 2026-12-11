import { parseEnvironment } from '../config/env.js';
import { createDatabase } from '../config/database.js';
import { workerPolling } from './backoff.js';
import { WorkerRepository } from './worker.repository.js';
import { WorkerService, type JobHandler } from './worker.service.js';
import { WorkerRuntime, workerMail } from './runtime.js';
import { WorkerTelemetry } from './telemetry.js';
import { StripeRepository } from '../modules/payments/stripe.repository.js';
import { StripeService } from '../modules/payments/stripe.service.js';
import { ticketCipherConfiguration } from '../modules/tickets/tickets.cipher.js';
import { cloudinaryConfiguration } from '../config/cloudinary.js';
import { CloudinaryProvider } from '../modules/catalog/image.provider.js';
import {
  createCloudinaryDeleteHandler,
  enqueueExpiredImageDeletes,
} from '../modules/catalog/image.service.js';

async function main() {
  const env = parseEnvironment(process.env);
  const db = createDatabase(env.DATABASE_URL, env.WORKER_DATABASE_POOL_MAX);
  // Correo por capability: producción exige Brevo; SMTP local solo dev/test.
  const mail = workerMail(env, process.env);
  // Sin configuración ni autorización de proveedor real: Stripe falla cerrado.
  const stripe = new StripeService(
    new StripeRepository(db),
    undefined,
    ticketCipherConfiguration(process.env),
  );
  const cloudinary = cloudinaryConfiguration(process.env);
  const imageProvider = cloudinary ? new CloudinaryProvider(cloudinary) : undefined;
  const handlers: Record<string, JobHandler> = stripe.provider ? stripe.handlers() : {};
  if (imageProvider) handlers.CLOUDINARY_DELETE = createCloudinaryDeleteHandler(db, imageProvider);
  const telemetry = new WorkerTelemetry((line) => process.stdout.write(`${line}\n`));
  const worker = new WorkerService(
    new WorkerRepository(db),
    handlers,
    mail,
    undefined,
    imageProvider ? { enqueue: (now) => enqueueExpiredImageDeletes(db, now) } : undefined,
    telemetry,
  );
  const runtime = new WorkerRuntime({
    polling: workerPolling(env),
    tick: () => worker.tick(),
    connect: () => db.$connect(),
    disconnect: () => db.$disconnect(),
    onError: () => {
      // Evento saneado: nunca incluir error, query, payload ni credenciales.
      telemetry.error(new Date());
    },
  });
  process.once('SIGINT', () => runtime.stop());
  process.once('SIGTERM', () => runtime.stop());
  telemetry.started(new Date());
  try {
    await runtime.start();
  } catch (error) {
    telemetry.error(new Date());
    throw error;
  } finally {
    telemetry.stopped(new Date());
  }
}

main().catch(() => {
  process.stderr.write('worker_failed_check_local_configuration\n');
  process.exitCode = 1;
});
