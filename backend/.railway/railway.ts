import {
  database as databaseService,
  defineRailway,
  github,
  project,
  service,
  type RailwayContext,
} from 'railway/iac';

const QA_PROJECT = 'coffees-pos-qa';
const QA_ENVIRONMENT = 'qa';
const QA_BRANCH = 'release/qa';

const QA_PHASES = ['postgres', 'api', 'worker'] as const;
type QaPhase = (typeof QA_PHASES)[number];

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

/**
 * Fase explícita de T32. Los recursos son acumulativos:
 * postgres -> [postgres], api -> [postgres, api], worker -> [postgres, api, worker].
 * Nunca se omite un recurso ya creado en una fase posterior.
 *
 * El plan de cada fase debe revisarse y exigir "0 to destroy" antes de apply.
 */
function qaPhase(): QaPhase {
  const value = process.env.QA_PHASE;
  if (!value || !QA_PHASES.includes(value as QaPhase)) {
    throw new Error(`QA_PHASE debe ser uno de: ${QA_PHASES.join(', ')}.`);
  }
  return value as QaPhase;
}

const repository = github('AILC03/ProyectoCafeteria', {
  branch: QA_BRANCH,
  rootDirectory: 'backend',
});

export default defineRailway((ctx) => {
  assertQaTarget(ctx);
  const phase = qaPhase();

  // Valores compartidos del entorno QA. El operador los crea una sola vez en
  // Project Settings -> Shared Variables. Las claves de cifrado no se generan
  // por servicio ni se regeneran en cada apply.
  const shared = {
    FRONTEND_ORIGIN: ctx.shared.FRONTEND_ORIGIN,
    PUBLIC_FRONTEND_ORIGIN: ctx.shared.PUBLIC_FRONTEND_ORIGIN,
    EDGE_PROXY_SECRET: ctx.shared.EDGE_PROXY_SECRET,
    TICKET_ENCRYPTION_KEY: ctx.shared.TICKET_ENCRYPTION_KEY,
    OUTBOX_ENCRYPTION_KEY: ctx.shared.OUTBOX_ENCRYPTION_KEY,
    MAIL_FROM: ctx.shared.MAIL_FROM,
    CLOUDINARY_CLOUD_NAME: ctx.shared.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: ctx.shared.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: ctx.shared.CLOUDINARY_API_SECRET,
    BREVO_API_KEY: ctx.shared.BREVO_API_KEY,
  };

  // PostgreSQL gestionado por Railway: privado por defecto. No se declara
  // TCP Proxy ni DATABASE_PUBLIC_URL; API y worker usan DATABASE_URL privada.
  // Se fija el major 17 validado localmente en lugar del 18 que propone el
  // helper `postgres()` por defecto.
  const database = databaseService('postgres', 'postgres', {
    image: 'ghcr.io/railwayapp-templates/postgres-ssl:17',
    output: 'DATABASE_URL',
    defaultMountPath: '/var/lib/postgresql/data',
    volume: { sizeMB: 500 },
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
      NODE_ENV: 'production',
      RAILPACK_NODE_VERSION: '22.24.0',
      DATABASE_URL: database.env.DATABASE_URL,
      AUTH_JWT_SECRET: { generator: '${{secret(64, "0123456789abcdef")}}', isSealed: true },
      AUTH_CSRF_SECRET: { generator: '${{secret(64, "0123456789abcdef")}}', isSealed: true },
      EDGE_PROXY_SECRET: shared.EDGE_PROXY_SECRET,
      TICKET_ENCRYPTION_KEY: shared.TICKET_ENCRYPTION_KEY,
      TICKET_KEY_VERSION: 'v1',
      OUTBOX_ENCRYPTION_KEY: shared.OUTBOX_ENCRYPTION_KEY,
      OUTBOX_KEY_VERSION: 'v1',
      API_DATABASE_POOL_MAX: '5',
      FRONTEND_ORIGIN: shared.FRONTEND_ORIGIN,
      PUBLIC_FRONTEND_ORIGIN: shared.PUBLIC_FRONTEND_ORIGIN,
      MAIL_FROM: shared.MAIL_FROM,
      MAIL_FROM_NAME: "Coffee's POS",
      CLOUDINARY_CLOUD_NAME: shared.CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: shared.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: shared.CLOUDINARY_API_SECRET,
    },
  });

  const worker = service('worker', {
    source: repository,
    build: 'npm ci --include=dev && npm run build',
    start: 'node dist/worker/main.js',
    env: {
      NODE_ENV: 'production',
      RAILPACK_NODE_VERSION: '22.24.0',
      DATABASE_URL: database.env.DATABASE_URL,
      TICKET_ENCRYPTION_KEY: shared.TICKET_ENCRYPTION_KEY,
      TICKET_KEY_VERSION: 'v1',
      OUTBOX_ENCRYPTION_KEY: shared.OUTBOX_ENCRYPTION_KEY,
      OUTBOX_KEY_VERSION: 'v1',
      WORKER_DATABASE_POOL_MAX: '2',
      WORKER_POLL_MIN_MS: '1000',
      WORKER_POLL_MAX_MS: '15000',
      FRONTEND_ORIGIN: shared.FRONTEND_ORIGIN,
      PUBLIC_FRONTEND_ORIGIN: shared.PUBLIC_FRONTEND_ORIGIN,
      MAIL_FROM: shared.MAIL_FROM,
      MAIL_FROM_NAME: "Coffee's POS",
      BREVO_API_KEY: shared.BREVO_API_KEY,
      CLOUDINARY_CLOUD_NAME: shared.CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: shared.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: shared.CLOUDINARY_API_SECRET,
    },
  });

  const resources =
    phase === 'postgres' ? [database] : phase === 'api' ? [database, api] : [database, api, worker];

  return project(QA_PROJECT, {
    environments: [QA_ENVIRONMENT],
    resources,
  });
});
