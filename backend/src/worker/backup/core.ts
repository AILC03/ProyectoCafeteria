import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, openSync } from 'node:fs';
import { chmod, mkdtemp, open, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

export type BackupConfig = {
  databaseUrl: string;
  ageRecipient: string;
};

export type FileSizeWatch = {
  path: string;
  maxBytes: number;
  code: string;
  intervalMs?: number;
};

export type CommandOptions = {
  env?: NodeJS.ProcessEnv;
  inputPath?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  watchFile?: FileSizeWatch;
  niceLevel?: number;
};

export type CommandRunner = (
  command: string,
  args: string[],
  options?: CommandOptions,
) => Promise<void>;

export type BackupManifest = {
  version: 1;
  objectKey: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  encryption: 'age';
  dumpFormat: 'pg_dump-custom';
};

export type BackupUpload = {
  key: string;
  body: Buffer;
  manifest: BackupManifest;
  dumpBytes?: number;
};

export type BackupCoreStageTimings = {
  pgDumpMs: number;
  encryptionMs: number;
  plaintextRemovalMs: number;
};

export type RunBackupOptions = {
  config: BackupConfig;
  upload: (input: BackupUpload) => Promise<void>;
  runner?: CommandRunner;
  now?: () => Date;
  /** Identificador ya generado por el servicio para reutilizarlo en la clave. */
  backupId?: string;
  createWorkspace?: () => Promise<string>;
  pgDumpBinary?: string;
  ageBinary?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  maxDumpBytes?: number;
  maxEncryptedBytes?: number;
  niceLevel?: number;
  monitorIntervalMs?: number;
  onWorkspace?: (workspace: string) => void;
};

const ALLOWED_CHILD_ENV = [
  'PATH',
  'HOME',
  'USERPROFILE',
  'SystemRoot',
  'WINDIR',
  'TEMP',
  'TMP',
  'TMPDIR',
  'LANG',
  'LC_ALL',
  'TZ',
];

/** Entorno mínimo para subprocesos: no hereda secretos de la aplicación. */
export function minimalChildEnv(extra: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const name of ALLOWED_CHILD_ENV) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  for (const [name, value] of Object.entries(extra)) {
    if (value !== undefined) env[name] = value;
  }
  return env;
}

/**
 * libpq no interpreta una URL completa en PGDATABASE; se descompone en variables
 * PG* para que pg_dump reciba solo las credenciales de backup y nunca por argv.
 */
export function postgresChildEnv(databaseUrl: string): Record<string, string> {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('URL de backup no válida.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:')
    throw new Error('URL de backup debe ser PostgreSQL.');
  const env: Record<string, string> = {};
  if (url.hostname) {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    env.PGHOST = decodeURIComponent(host);
  }
  env.PGPORT = url.port || '5432';
  if (url.username) env.PGUSER = decodeURIComponent(url.username);
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  const database = url.pathname.replace(/^\//, '');
  if (database) env.PGDATABASE = decodeURIComponent(database);
  const sslmode = url.searchParams.get('sslmode');
  if (sslmode) env.PGSSLMODE = sslmode;
  const sslrootcert = url.searchParams.get('sslrootcert');
  if (sslrootcert) env.PGSSLROOTCERT = sslrootcert;
  return env;
}

const DUMP_MAGIC = Buffer.from('PGDMP', 'ascii');
const AGE_MAGIC = Buffer.from('age-encryption.org/v1\n', 'ascii');

export function parseBackupConfig(env: Record<string, string | undefined>): BackupConfig {
  const databaseUrl = env.DATABASE_URL?.trim();
  const ageRecipient = env.AGE_PUBLIC_RECIPIENT?.trim();
  const missing: string[] = [];
  if (!databaseUrl) missing.push('DATABASE_URL');
  if (!ageRecipient) missing.push('AGE_PUBLIC_RECIPIENT');
  if (missing.length > 0)
    throw new Error(`Configuración de backup incompleta: ${missing.join(', ')}`);
  let url: URL;
  try {
    url = new URL(databaseUrl!);
  } catch {
    throw new Error('DATABASE_URL de backup no es válida.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:')
    throw new Error('DATABASE_URL de backup debe ser PostgreSQL.');
  if (!/^age1[0-9a-z]{20,}$/i.test(ageRecipient!))
    throw new Error('AGE_PUBLIC_RECIPIENT no es un destinatario age válido.');
  return { databaseUrl: databaseUrl!, ageRecipient: ageRecipient! };
}

export function backupObjectKey(createdAt: Date, id: string = randomUUID()): string {
  const year = createdAt.getUTCFullYear();
  const month = String(createdAt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(createdAt.getUTCDate()).padStart(2, '0');
  const stamp = createdAt.toISOString().replace(/[:.]/g, '-');
  return `postgres/${year}/${month}/${day}/cafeteria-${stamp}-${id}.dump.age`;
}

export function createManifest(objectKey: string, createdAt: Date, body: Buffer): BackupManifest {
  return {
    version: 1,
    objectKey,
    createdAt: createdAt.toISOString(),
    sizeBytes: body.byteLength,
    sha256: createHash('sha256').update(body).digest('hex'),
    encryption: 'age',
    dumpFormat: 'pg_dump-custom',
  };
}

async function assertDumpFile(path: string, maxDumpBytes?: number): Promise<number> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new Error('pg_dump no generó el archivo esperado.');
  }
  if (!info.isFile() || info.size < DUMP_MAGIC.length + 1)
    throw new Error('El dump está vacío o incompleto.');
  if (maxDumpBytes !== undefined && info.size > maxDumpBytes)
    throw new Error('BACKUP_DUMP_TOO_LARGE');
  const handle = await open(path, 'r');
  try {
    const magic = Buffer.alloc(DUMP_MAGIC.length);
    const { bytesRead } = await handle.read(magic, 0, magic.length, 0);
    if (bytesRead !== DUMP_MAGIC.length || !magic.equals(DUMP_MAGIC))
      throw new Error('El dump no tiene el formato custom de PostgreSQL.');
  } finally {
    await handle.close();
  }
  return info.size;
}

async function assertEncryptedFile(path: string, maxEncryptedBytes?: number): Promise<Buffer> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new Error('age no generó el archivo cifrado.');
  }
  if (!info.isFile() || info.size <= AGE_MAGIC.length)
    throw new Error('El archivo cifrado está vacío.');
  if (maxEncryptedBytes !== undefined && info.size > maxEncryptedBytes)
    throw new Error('BACKUP_ENCRYPTED_TOO_LARGE');
  const bytes = await readFile(path);
  if (!bytes.subarray(0, AGE_MAGIC.length).equals(AGE_MAGIC))
    throw new Error('El archivo no tiene formato age.');
  return bytes;
}

export async function runBackup(options: RunBackupOptions): Promise<{
  objectKey: string;
  manifest: BackupManifest;
  dumpBytes?: number;
  stageTimings?: BackupCoreStageTimings;
}> {
  const runner = options.runner ?? runCommand;
  const now = options.now ?? (() => new Date());
  const workspace = await (
    options.createWorkspace ?? (() => mkdtemp(join(tmpdir(), 'cafeteria-backup-')))
  )();
  const dumpPath = join(workspace, 'backup.dump');
  const encryptedPath = join(workspace, 'backup.dump.age');
  const watchInterval = options.monitorIntervalMs;
  try {
    await chmod(workspace, 0o700).catch(() => undefined);
    options.onWorkspace?.(workspace);
    const dumpStarted = performance.now();
    await runner(
      options.pgDumpBinary ?? 'pg_dump',
      ['--format=custom', '--no-owner', '--no-privileges', '--file', dumpPath],
      {
        env: minimalChildEnv(postgresChildEnv(options.config.databaseUrl)),
        timeoutMs: options.timeoutMs,
        signal: options.signal,
        niceLevel: options.niceLevel,
        watchFile:
          options.maxDumpBytes !== undefined
            ? {
                path: dumpPath,
                maxBytes: options.maxDumpBytes,
                code: 'BACKUP_DUMP_TOO_LARGE',
                intervalMs: watchInterval,
              }
            : undefined,
      },
    );
    const dumpBytes = await assertDumpFile(dumpPath, options.maxDumpBytes);
    const pgDumpMs = Math.round(performance.now() - dumpStarted);
    await chmod(dumpPath, 0o600).catch(() => undefined);
    const encryptionStarted = performance.now();
    await runner(
      options.ageBinary ?? 'age',
      ['--encrypt', '--recipient', options.config.ageRecipient, '--output', encryptedPath],
      {
        inputPath: dumpPath,
        env: minimalChildEnv(),
        timeoutMs: options.timeoutMs,
        signal: options.signal,
        niceLevel: options.niceLevel,
        watchFile:
          options.maxEncryptedBytes !== undefined
            ? {
                path: encryptedPath,
                maxBytes: options.maxEncryptedBytes,
                code: 'BACKUP_ENCRYPTED_TOO_LARGE',
                intervalMs: watchInterval,
              }
            : undefined,
      },
    );
    const encrypted = await assertEncryptedFile(encryptedPath, options.maxEncryptedBytes);
    const encryptionMs = Math.round(performance.now() - encryptionStarted);
    await chmod(encryptedPath, 0o600).catch(() => undefined);
    // Elimina el plaintext antes de la subida; el workspace se limpia igualmente.
    const removalStarted = performance.now();
    await rm(dumpPath, { force: true });
    const plaintextRemovalMs = Math.round(performance.now() - removalStarted);
    const createdAt = now();
    const objectKey = backupObjectKey(createdAt, options.backupId);
    const manifest = createManifest(objectKey, createdAt, encrypted);
    await options.upload({ key: objectKey, body: encrypted, manifest, dumpBytes });
    return {
      objectKey,
      manifest,
      dumpBytes,
      stageTimings: { pgDumpMs, encryptionMs, plaintextRemovalMs },
    };
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

/**
 * nice +N no requiere privilegios para bajar la prioridad. En Linux se usa si
 * el binario existe en la imagen; el proceso principal del worker conserva su
 * prioridad original.
 */
export function nicePrefix(
  command: string,
  args: string[],
  niceLevel?: number,
): { command: string; args: string[] } {
  if (!niceLevel || niceLevel <= 0 || process.platform !== 'linux') return { command, args };
  const niceBinary = ['/usr/bin/nice', '/bin/nice'].find((candidate) => existsSync(candidate));
  if (!niceBinary) return { command, args };
  return { command: niceBinary, args: ['-n', String(niceLevel), command, ...args] };
}

export async function runCommand(
  command: string,
  args: string[],
  options: CommandOptions = {},
): Promise<void> {
  if (options.signal?.aborted) throw new Error(`${command} cancelado.`);
  let input: number | 'ignore' = 'ignore';
  if (options.inputPath) input = openSync(options.inputPath, 'r');
  const invocation = nicePrefix(command, args, options.niceLevel);
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(invocation.command, invocation.args, {
        env: options.env ?? process.env,
        stdio: [input, 'ignore', 'pipe'],
      });
      let settled = false;
      let timer: NodeJS.Timeout | undefined;
      let watchTimer: NodeJS.Timeout | undefined;
      let killTimer: NodeJS.Timeout | undefined;
      let closed = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (watchTimer) clearTimeout(watchTimer);
        if (killTimer) clearTimeout(killTimer);
        options.signal?.removeEventListener('abort', aborted);
        if (error) reject(error);
        else resolve();
      };
      const kill = () => {
        if (closed || child.killed) return;
        child.kill('SIGTERM');
        killTimer = setTimeout(() => {
          if (!closed) {
            try {
              child.kill('SIGKILL');
            } catch {
              // Proceso ya terminado.
            }
          }
        }, 5000);
        killTimer.unref?.();
      };
      const aborted = () => {
        kill();
        finish(new Error(`${command} cancelado.`));
      };
      if (options.timeoutMs !== undefined) {
        timer = setTimeout(() => {
          kill();
          finish(new Error(`${command} excedió el timeout.`));
        }, options.timeoutMs);
        timer.unref?.();
      }
      const watch = options.watchFile;
      if (watch) {
        const interval = watch.intervalMs ?? 200;
        const check = async () => {
          if (settled || closed) return;
          try {
            const info = await stat(watch.path);
            if (info.size > watch.maxBytes) {
              kill();
              finish(new Error(watch.code));
              return;
            }
          } catch {
            // El archivo aún no existe; se reintenta mientras el proceso siga.
          }
          if (!settled && !closed) {
            watchTimer = setTimeout(() => void check(), interval);
            watchTimer.unref?.();
          }
        };
        watchTimer = setTimeout(() => void check(), interval);
        watchTimer.unref?.();
      }
      options.signal?.addEventListener('abort', aborted, { once: true });
      let stderr = '';
      child.stderr?.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += chunk.toString('utf8');
      });
      child.once('error', () => {
        closed = true;
        finish(new Error(`No se pudo ejecutar ${command}.`));
      });
      child.once('close', (code) => {
        closed = true;
        if (code === 0) finish();
        else finish(new Error(`${command} falló con código ${code ?? 'desconocido'}.`));
      });
    });
  } finally {
    if (typeof input === 'number') closeSync(input);
  }
}
