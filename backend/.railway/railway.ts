import { defineRailway, github, postgres, preserve, project, service } from 'railway/iac';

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

export default defineRailway(() => {
  const database = postgres('postgres');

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

  return project('cafeteria-produccion', {
    resources: [api, worker, database],
  });
});
