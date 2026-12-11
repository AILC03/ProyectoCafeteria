import { resolve } from 'node:path';
import { emitKeypressEvents } from 'node:readline';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { hash, argon2id } from 'argon2';
import { createDatabase } from '../src/config/database.js';

const LOCAL_DATABASES = new Set(['/cafeteria', '/ProyectoCafeteria']);
const LOCAL_ENVIRONMENTS = new Set(['development', 'test']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const ADMIN_USERNAME = 'AngelAdmin';
const REMOTE_CONFIRMATION = 'CREAR';
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 24;
const SENSITIVE_ARGUMENT = /^--(?:password|pass|pin)(?:=|$)/i;

export class AdminToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminToolError';
  }
}

export type AdminStore = {
  findRole(name: string): Promise<{ id: bigint } | null>;
  findUser(username: string): Promise<{ id: bigint } | null>;
  createUser(data: {
    accountType: 'STAFF';
    roleId: bigint;
    name: string;
    username: string;
    passwordHash: string;
  }): Promise<void>;
  disconnect(): Promise<void>;
};

export type RunAdminOptions = {
  args: string[];
  env: { DATABASE_URL?: string; NODE_ENV?: string };
  stdinIsTTY: boolean;
  readSecret(prompt: string): Promise<string>;
  readConfirmation(prompt: string): Promise<string>;
  hashPassword(password: string): Promise<string>;
  openStore(connectionString: string): AdminStore;
  log(message: string): void;
};

function parseDatabaseUrl(raw: string | undefined): URL {
  if (!raw) throw new AdminToolError('Falta DATABASE_URL; no se muestran valores.');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AdminToolError('DATABASE_URL no es válida.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:')
    throw new AdminToolError('DATABASE_URL debe ser PostgreSQL.');
  return url;
}

export function assertNoSensitiveArguments(args: string[]): void {
  if (args.some((argument) => SENSITIVE_ARGUMENT.test(argument)))
    throw new AdminToolError('No pases contraseñas por argumentos; usa el prompt oculto.');
}

/**
 * Fail closed: without `--remote` only a local development database is allowed.
 * With `--remote` the connection must still arrive through a loopback tunnel;
 * a direct remote host is rejected.
 */
export function resolveAdminTarget(
  rawUrl: string | undefined,
  nodeEnv: string | undefined,
  remote: boolean,
): URL {
  const url = parseDatabaseUrl(rawUrl);
  const loopback = LOOPBACK_HOSTS.has(url.hostname);
  if (remote) {
    if (!loopback)
      throw new AdminToolError('--remote exige un túnel loopback (localhost/127.0.0.1/[::1]).');
    return url;
  }
  if (nodeEnv === 'production')
    throw new AdminToolError('Producción requiere --remote sobre un túnel loopback autorizado.');
  if (!LOCAL_ENVIRONMENTS.has(nodeEnv ?? ''))
    throw new AdminToolError('Sin --remote solo se permite NODE_ENV=development o test.');
  if (!loopback || !LOCAL_DATABASES.has(url.pathname))
    throw new AdminToolError('Solo desarrollo local o --remote por túnel loopback.');
  return url;
}

export function assertPassword(password: string): void {
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD)
    throw new AdminToolError(
      `La contraseña debe tener entre ${MIN_PASSWORD} y ${MAX_PASSWORD} caracteres.`,
    );
}

export function hashAdminPassword(password: string): Promise<string> {
  return hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export function createAdminStore(connectionString: string): AdminStore {
  const db = createDatabase(connectionString);
  return {
    findRole: (name) => db.role.findUnique({ where: { name }, select: { id: true } }),
    findUser: (username) => db.user.findUnique({ where: { username }, select: { id: true } }),
    createUser: async (data) => {
      await db.user.create({ data });
    },
    disconnect: () => db.$disconnect(),
  };
}

export async function runCreateAdmin(options: RunAdminOptions): Promise<void> {
  assertNoSensitiveArguments(options.args);
  if (!options.stdinIsTTY)
    throw new AdminToolError('Se requiere una terminal interactiva (TTY) para este comando.');

  const remote = options.args.includes('--remote');
  const target = resolveAdminTarget(options.env.DATABASE_URL, options.env.NODE_ENV, remote);

  if (remote) {
    const confirmation = await options.readConfirmation(
      `Vas a crear un administrador por el túnel ${target.host}. Escribe ${REMOTE_CONFIRMATION} para continuar: `,
    );
    if (confirmation.trim().toUpperCase() !== REMOTE_CONFIRMATION)
      throw new AdminToolError('Confirmación remota incorrecta; no se creó el administrador.');
  }

  const password = await options.readSecret('Contraseña de AngelAdmin (8–24 caracteres, oculta): ');
  assertPassword(password);
  const confirmation = await options.readSecret('Confirma contraseña (oculta): ');
  if (password !== confirmation) throw new AdminToolError('Las contraseñas no coinciden.');

  const passwordHash = await options.hashPassword(password);
  const store = options.openStore(target.href);
  try {
    const role = await store.findRole('ADMINISTRADOR');
    if (!role) throw new AdminToolError('Ejecuta primero db:seed (rol ADMINISTRADOR ausente).');
    const existing = await store.findUser(ADMIN_USERNAME);
    if (existing)
      throw new AdminToolError(
        'AngelAdmin ya existe; no se modificó ni restableció su contraseña.',
      );
    await store.createUser({
      accountType: 'STAFF',
      roleId: role.id,
      name: ADMIN_USERNAME,
      username: ADMIN_USERNAME,
      passwordHash,
    });
    options.log('AngelAdmin creado con Argon2id. No hay contraseña guardada en archivos.');
  } finally {
    await store.disconnect();
  }
}

function readSecret(prompt: string): Promise<string> {
  if (!process.stdin.isTTY)
    throw new AdminToolError('Ejecuta este comando en tu terminal local interactiva.');
  process.stdout.write(prompt);
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      process.stdin.removeListener('keypress', onKey);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    const onKey = (text: string | undefined, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === 'c') {
        finish();
        reject(new AdminToolError('Cancelado.'));
      } else if (key.name === 'return') {
        finish();
        resolve(value);
      } else if (key.name === 'backspace') value = Array.from(value).slice(0, -1).join('');
      else if (text && !key.ctrl && !text.includes('\u001b') && !/[\r\n]/.test(text)) value += text;
    };
    process.stdin.on('keypress', onKey);
  });
}

async function readConfirmation(prompt: string): Promise<string> {
  if (!process.stdin.isTTY)
    throw new AdminToolError('Ejecuta este comando en tu terminal local interactiva.');
  const interface_ = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await interface_.question(prompt);
  } finally {
    interface_.close();
  }
}

async function main(): Promise<void> {
  await import('dotenv/config');
  await runCreateAdmin({
    args: process.argv.slice(2),
    env: { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV },
    stdinIsTTY: Boolean(process.stdin.isTTY),
    readSecret,
    readConfirmation,
    hashPassword: hashAdminPassword,
    openStore: createAdminStore,
    log: (message) => console.info(message),
  });
}

const entrypoint = process.argv[1];
if (entrypoint && resolve(entrypoint) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(
      error instanceof AdminToolError
        ? error.message
        : 'No se creó administrador. Revisa configuración local; no se muestran secretos.',
    );
    process.exitCode = 1;
  });
}
