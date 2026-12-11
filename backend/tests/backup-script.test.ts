import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  backupObjectKey,
  createManifest,
  parseBackupConfig,
  runBackup,
  type CommandRunner,
} from '../scripts/backup.js';

const databaseUrl = 'postgresql://user:very-secret-password@db.internal:5432/cafeteria';
const ageRecipient = 'age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
const createdAt = new Date('2026-12-11T12:00:00.000Z');

async function workspace(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'backup-test-'));
}

function fakeRunner(options: { dump?: Buffer; encrypted?: Buffer; fail?: string } = {}) {
  const calls: Array<{ command: string; args: string[]; env?: NodeJS.ProcessEnv }> = [];
  const runner: CommandRunner = vi.fn(async (command, args, commandOptions) => {
    calls.push({ command, args, env: commandOptions?.env });
    if (command === options.fail) throw new Error(`${command} failed with private detail`);
    if (command === 'pg_dump') {
      const target = args[args.indexOf('--file') + 1]!;
      const body = options.dump ?? Buffer.concat([Buffer.from('PGDMP'), Buffer.from('fixture')]);
      await writeFile(target, body);
    } else if (command === 'age') {
      const target = args[args.indexOf('--output') + 1]!;
      await writeFile(
        target,
        options.encrypted ?? Buffer.from('age-encryption.org/v1\nciphertext-fixture'),
      );
    }
  });
  return { calls, runner };
}

describe('utilidades de backup y cifrado', () => {
  it('exige configuración completa sin exponer valores', () => {
    expect(() => parseBackupConfig({})).toThrow('DATABASE_URL, AGE_PUBLIC_RECIPIENT');
    expect(() =>
      parseBackupConfig({ DATABASE_URL: 'mysql://secret', AGE_PUBLIC_RECIPIENT: ageRecipient }),
    ).toThrow('debe ser PostgreSQL');
    expect(() =>
      parseBackupConfig({ DATABASE_URL: databaseUrl, AGE_PUBLIC_RECIPIENT: 'short' }),
    ).toThrow('AGE_PUBLIC_RECIPIENT');
    expect(() => parseBackupConfig({})).not.toThrow('very-secret-password');
  });

  it('cifra el dump, sube el objeto y no deja plaintext en el workspace', async () => {
    const dir = await workspace();
    const { calls, runner } = fakeRunner();
    let uploaded: { key: string; body: Buffer; manifest: Record<string, unknown> } | undefined;
    const upload = vi.fn(async (input: typeof uploaded) => {
      uploaded = input;
    });

    const result = await runBackup({
      config: { databaseUrl, ageRecipient },
      runner,
      createWorkspace: async () => dir,
      now: () => createdAt,
      upload,
    });

    expect(existsSync(dir)).toBe(false);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(uploaded?.key).toBe(result.objectKey);
    expect(uploaded?.body.toString()).toBe('age-encryption.org/v1\nciphertext-fixture');

    const dumpCall = calls.find((call) => call.command === 'pg_dump')!;
    expect(dumpCall.args).toEqual([
      '--format=custom',
      '--no-owner',
      '--no-privileges',
      '--file',
      expect.stringContaining('backup.dump'),
    ]);
    expect(dumpCall.env?.PGDATABASE).toBe(databaseUrl);
    expect(dumpCall.args.join(' ')).not.toContain('very-secret-password');
    expect(dumpCall.args.join(' ')).not.toContain(databaseUrl);

    expect(uploaded?.manifest).toMatchObject({
      version: 1,
      sizeBytes: Buffer.byteLength('age-encryption.org/v1\nciphertext-fixture'),
      sha256: createHash('sha256')
        .update('age-encryption.org/v1\nciphertext-fixture')
        .digest('hex'),
      encryption: 'age',
      dumpFormat: 'pg_dump-custom',
      createdAt: createdAt.toISOString(),
    });
    expect(JSON.stringify(uploaded?.manifest)).not.toContain('very-secret-password');
    expect(JSON.stringify(uploaded?.manifest)).not.toContain(ageRecipient);
  });

  it('un fallo de pg_dump no sube ni deja workspace', async () => {
    const dir = await workspace();
    const { runner } = fakeRunner({ fail: 'pg_dump' });
    const upload = vi.fn();

    await expect(
      runBackup({
        config: { databaseUrl, ageRecipient },
        runner,
        createWorkspace: async () => dir,
        upload,
      }),
    ).rejects.toThrow('pg_dump failed');
    expect(upload).not.toHaveBeenCalled();
    expect(existsSync(dir)).toBe(false);
  });

  it('rechaza un dump corrupto o vacío antes de cifrar', async () => {
    for (const dump of [Buffer.from('not-a-pg-dump'), Buffer.from('')]) {
      const dir = await workspace();
      const { calls, runner } = fakeRunner({ dump });
      const upload = vi.fn();

      await expect(
        runBackup({
          config: { databaseUrl, ageRecipient },
          runner,
          createWorkspace: async () => dir,
          upload,
        }),
      ).rejects.toThrow(/dump/);
      expect(calls.some((call) => call.command === 'age')).toBe(false);
      expect(upload).not.toHaveBeenCalled();
      expect(existsSync(dir)).toBe(false);
    }
  });

  it('rechaza un cifrado vacío o sin formato age y no registra éxito de backup', async () => {
    for (const encrypted of [
      Buffer.alloc(0),
      Buffer.from('not-an-age-file-but-long-enough'),
    ]) {
      const dir = await workspace();
      const { runner } = fakeRunner({ encrypted });
      const upload = vi.fn();

      await expect(
        runBackup({
          config: { databaseUrl, ageRecipient },
          runner,
          createWorkspace: async () => dir,
          upload,
        }),
      ).rejects.toThrow(/cifrado|age/);
      expect(upload).not.toHaveBeenCalled();
      expect(existsSync(dir)).toBe(false);
    }
  });

  it('un fallo del proceso age no sube ni deja workspace', async () => {
    const dir = await workspace();
    const { runner } = fakeRunner({ fail: 'age' });
    const upload = vi.fn();

    await expect(
      runBackup({
        config: { databaseUrl, ageRecipient },
        runner,
        createWorkspace: async () => dir,
        upload,
      }),
    ).rejects.toThrow('age failed');
    expect(upload).not.toHaveBeenCalled();
    expect(existsSync(dir)).toBe(false);
  });

  it('un fallo de upload no registra backup exitoso y limpia el workspace', async () => {
    const dir = await workspace();
    const { runner } = fakeRunner();
    const upload = vi.fn().mockRejectedValue(new Error('R2 unavailable'));

    await expect(
      runBackup({
        config: { databaseUrl, ageRecipient },
        runner,
        createWorkspace: async () => dir,
        upload,
      }),
    ).rejects.toThrow('R2 unavailable');
    expect(existsSync(dir)).toBe(false);
  });

  it('genera claves y manifiestos estables y sin datos sensibles', async () => {
    const key = backupObjectKey(createdAt, 'fixture-id');
    expect(key).toBe('postgres/2026/12/11/cafeteria-2026-12-11T12-00-00-000Z-fixture-id.dump.age');
    const body = Buffer.from('encrypted');
    const manifest = createManifest(key, createdAt, body);
    expect(manifest.sha256).toHaveLength(64);
    expect(manifest.sizeBytes).toBe(body.byteLength);
  });

  it('el workspace se elimina incluso si el upload falla', async () => {
    const dir = await workspace();
    const { runner } = fakeRunner();
    await expect(
      runBackup({
        config: { databaseUrl, ageRecipient },
        runner,
        createWorkspace: async () => dir,
        upload: async () => {
          throw new Error('fail');
        },
      }),
    ).rejects.toThrow('fail');
    expect(existsSync(join(dir, 'backup.dump'))).toBe(false);
  });

  it('no conserva el dump legible tras el éxito', async () => {
    const dir = await workspace();
    const { runner } = fakeRunner();
    let dumpPath = '';
    await runBackup({
      config: { databaseUrl, ageRecipient },
      runner,
      createWorkspace: async () => dir,
      upload: async (input) => {
        dumpPath = join(dir, 'backup.dump');
        expect(input.body.toString()).not.toContain('PGDMP');
      },
    });
    expect(dumpPath).not.toBe('');
    await expect(readFile(dumpPath)).rejects.toThrow();
  });
});
