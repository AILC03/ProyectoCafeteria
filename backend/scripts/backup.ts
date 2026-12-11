import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { chmod, mkdtemp, open, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type BackupConfig = {
  databaseUrl: string;
  ageRecipient: string;
};

export type CommandOptions = {
  env?: NodeJS.ProcessEnv;
  inputPath?: string;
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
};

export type RunBackupOptions = {
  config: BackupConfig;
  upload: (input: BackupUpload) => Promise<void>;
  runner?: CommandRunner;
  now?: () => Date;
  createWorkspace?: () => Promise<string>;
  pgDumpBinary?: string;
  ageBinary?: string;
};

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

async function assertDumpFile(path: string): Promise<void> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new Error('pg_dump no generó el archivo esperado.');
  }
  if (!info.isFile() || info.size < DUMP_MAGIC.length + 1)
    throw new Error('El dump está vacío o incompleto.');
  const handle = await open(path, 'r');
  try {
    const magic = Buffer.alloc(DUMP_MAGIC.length);
    const { bytesRead } = await handle.read(magic, 0, magic.length, 0);
    if (bytesRead !== DUMP_MAGIC.length || !magic.equals(DUMP_MAGIC))
      throw new Error('El dump no tiene el formato custom de PostgreSQL.');
  } finally {
    await handle.close();
  }
}

async function assertEncryptedFile(path: string): Promise<Buffer> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new Error('age no generó el archivo cifrado.');
  }
  if (!info.isFile() || info.size <= AGE_MAGIC.length)
    throw new Error('El archivo cifrado está vacío.');
  const bytes = await readFile(path);
  if (!bytes.subarray(0, AGE_MAGIC.length).equals(AGE_MAGIC))
    throw new Error('El archivo no tiene formato age.');
  return bytes;
}

export async function runBackup(options: RunBackupOptions): Promise<{
  objectKey: string;
  manifest: BackupManifest;
}> {
  const runner = options.runner ?? runCommand;
  const now = options.now ?? (() => new Date());
  const workspace = await (
    options.createWorkspace ?? (() => mkdtemp(join(tmpdir(), 'cafeteria-backup-')))
  )();
  const dumpPath = join(workspace, 'backup.dump');
  const encryptedPath = join(workspace, 'backup.dump.age');
  try {
    await chmod(workspace, 0o700).catch(() => undefined);
    await runner(
      options.pgDumpBinary ?? 'pg_dump',
      ['--format=custom', '--no-owner', '--no-privileges', '--file', dumpPath],
      { env: { ...process.env, PGDATABASE: options.config.databaseUrl } },
    );
    await assertDumpFile(dumpPath);
    await chmod(dumpPath, 0o600).catch(() => undefined);
    await runner(
      options.ageBinary ?? 'age',
      ['--encrypt', '--recipient', options.config.ageRecipient, '--output', encryptedPath],
      { inputPath: dumpPath },
    );
    const encrypted = await assertEncryptedFile(encryptedPath);
    await chmod(encryptedPath, 0o600).catch(() => undefined);
    // Elimina el plaintext antes de la subida; el workspace se limpia igualmente.
    await rm(dumpPath, { force: true });
    const createdAt = now();
    const objectKey = backupObjectKey(createdAt);
    const manifest = createManifest(objectKey, createdAt, encrypted);
    await options.upload({ key: objectKey, body: encrypted, manifest });
    return { objectKey, manifest };
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

async function runCommand(
  command: string,
  args: string[],
  options: CommandOptions = {},
): Promise<void> {
  let input: number | 'ignore' = 'ignore';
  if (options.inputPath) input = openSync(options.inputPath, 'r');
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(command, args, {
        env: options.env ?? process.env,
        stdio: [input, 'ignore', 'pipe'],
      });
      let stderr = '';
      child.stderr?.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += chunk.toString('utf8');
      });
      child.once('error', () => reject(new Error(`No se pudo ejecutar ${command}.`)));
      child.once('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`${command} falló con código ${code ?? 'desconocido'}.`));
      });
    });
  } finally {
    if (typeof input === 'number') closeSync(input);
  }
}
