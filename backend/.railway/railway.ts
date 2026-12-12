import {
  database as databaseService,
  defineRailway,
  github,
  preserve,
  project,
  service,
  type RailwayContext,
} from 'railway/iac';

const QA_PROJECT = 'coffees-pos-qa';
const QA_ENVIRONMENT = 'qa';

/**
 * Falla cerrado si la CLI apunta a otro proyecto o entorno.
 *
 * `project('...')` solo etiqueta el grafo: no selecciona el destino remoto.
 * El destino real lo elige el proyecto/entorno vinculado en Railway, por eso
 * la comprobación se hace antes de construir cualquier recurso.
 */
function assertQaTarget(ctx: RailwayContext): void {
  const environments = [ctx.environment, ctx.environmentName].filter(
    (value): value is string => value !== undefined,
  );

  if (environments.length === 0 || environments.some((value) => value !== QA_ENVIRONMENT)) {
    throw new Error(
      `Railway IaC solo admite el entorno "${QA_ENVIRONMENT}" de "${QA_PROJECT}"; ` +
        `destino recibido: "${environments.join(', ') || 'sin entorno'}".`,
    );
  }

  if (ctx.projectName !== undefined && ctx.projectName !== QA_PROJECT) {
    throw new Error(
      `Railway IaC solo admite el proyecto "${QA_PROJECT}"; ` +
        `proyecto vinculado: "${ctx.projectName}".`,
    );
  }

  if (ctx.command === 'apply' && ctx.projectName !== QA_PROJECT) {
    throw new Error(
      `Railway IaC exige que el proyecto vinculado sea "${QA_PROJECT}" antes de aplicar.`,
    );
  }
}

const repository = github('AILC03/ProyectoCafeteria', {
  branch: 'dev',
  rootDirectory: 'backend',
});

const common = {
  TICKET_ENCRYPTION_KEY: preserve(),
  OUTBOX_ENCRYPTION_KEY: preserve(),
  CLOUDINARY_API_KEY: preserve(),
  CLOUDINARY_API_SECRET: preserve(),
};

export default defineRailway((ctx) => {
  assertQaTarget(ctx);

  // PostgreSQL gestionado por Railway: privado por defecto. No se declara
  // TCP Proxy ni DATABASE_PUBLIC_URL; API y worker usan DATABASE_URL privada.
  // Se fija el major 17 validado localmente en lugar del 18 que propone el
  // helper `postgres()` por defecto.
  const database = databaseService('postgres', 'postgres', {
    image: 'ghcr.io/railwayapp-templates/postgres-ssl:17',
    output: 'DATABASE_URL',
    defaultMountPath: '/var/lib/postgresql/data',
    volume: { sizeMB: 512 },
  });

  // Único ejecutor de migraciones: solo el preDeploy de la API ejecuta
  // `prisma migrate deploy`. El worker nunca migra.
  const api = service('api', {
    source: repository,
    build: 'npm ci --include=dev && npm run build',
    start: 'node dist/server.js',
    healthcheck: '/api/v1/ready',
    healthcheckTimeout: 120,
    preDeploy: 'npx prisma migrate deploy',
    env: {
      ...common,
      EDGE_PROXY_SECRET: preserve(),
      AUTH_JWT_SECRET: preserve(),
      AUTH_CSRF_SECRET: preserve(),
      NODE_ENV: 'production',
      RAILPACK_NODE_VERSION: '22.24.0',
      DATABASE_URL: database.env.DATABASE_URL,
      API_DATABASE_POOL_MAX: '5',
      FRONTEND_ORIGIN: preserve(),
      PUBLIC_FRONTEND_ORIGIN: preserve(),
      MAIL_FROM: preserve(),
      MAIL_FROM_NAME: "Coffee's POS",
      CLOUDINARY_CLOUD_NAME: preserve(),
    },
  });

  const worker = service('worker', {
    source: repository,
    build: 'npm ci --include=dev && npm run build',
    start: 'node dist/worker/main.js',
    env: {
      ...common,
      BREVO_API_KEY: preserve(),
      NODE_ENV: 'production',
      RAILPACK_NODE_VERSION: '22.24.0',
      DATABASE_URL: database.env.DATABASE_URL,
      WORKER_DATABASE_POOL_MAX: '2',
      WORKER_POLL_MIN_MS: '1000',
      WORKER_POLL_MAX_MS: '15000',
      FRONTEND_ORIGIN: preserve(),
      PUBLIC_FRONTEND_ORIGIN: preserve(),
      MAIL_FROM: preserve(),
      MAIL_FROM_NAME: "Coffee's POS",
      CLOUDINARY_CLOUD_NAME: preserve(),
    },
  });

  return project(QA_PROJECT, {
    environments: [QA_ENVIRONMENT],
    resources: [api, worker, database],
  });
});
