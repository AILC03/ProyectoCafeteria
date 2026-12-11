import { verify } from 'argon2';
import { describe, expect, it } from 'vitest';
import {
  AdminToolError,
  hashAdminPassword,
  runCreateAdmin,
  type AdminStore,
  type RunAdminOptions,
} from '../scripts/create-admin.js';

type CreatedUser = Parameters<AdminStore['createUser']>[0];

function fakeOptions(overrides: Partial<RunAdminOptions> = {}) {
  const calls = {
    created: [] as CreatedUser[],
    hashed: [] as string[],
    disconnected: 0,
    opened: [] as string[],
    confirmations: [] as string[],
  };
  const logs: string[] = [];
  const store: AdminStore = {
    findRole: async () => ({ id: 1n }),
    findUser: async () => null,
    createUser: async (data) => {
      calls.created.push(data);
    },
    disconnect: async () => {
      calls.disconnected += 1;
    },
  };
  let secretIndex = 0;
  const secrets = ['ClaveSegura42', 'ClaveSegura42'];
  const options: RunAdminOptions = {
    args: [],
    env: { DATABASE_URL: 'postgresql://localhost:5432/cafeteria', NODE_ENV: 'development' },
    stdinIsTTY: true,
    readSecret: async () => secrets[secretIndex++] ?? '',
    readConfirmation: async (prompt) => {
      calls.confirmations.push(prompt);
      return 'CREAR';
    },
    hashPassword: async (password) => {
      calls.hashed.push(password);
      return 'hashed-value';
    },
    openStore: (connectionString) => {
      calls.opened.push(connectionString);
      return store;
    },
    log: (message) => {
      logs.push(message);
    },
    ...overrides,
  };
  return { options, calls, logs };
}

describe('herramienta de administrador inicial', () => {
  it('crea el administrador local con Argon2id y sin imprimir la contraseña', async () => {
    const { options, calls, logs } = fakeOptions();
    await runCreateAdmin(options);

    expect(calls.created).toEqual([
      {
        accountType: 'STAFF',
        roleId: 1n,
        name: 'AngelAdmin',
        username: 'AngelAdmin',
        passwordHash: 'hashed-value',
      },
    ]);
    expect(calls.hashed).toEqual(['ClaveSegura42']);
    expect(calls.disconnected).toBe(1);
    expect(calls.confirmations).toHaveLength(0);
    expect(logs.join('\n')).not.toContain('ClaveSegura42');
  });

  it('rechaza producción sin --remote aunque la URL sea loopback', async () => {
    const { options, calls } = fakeOptions({
      env: { DATABASE_URL: 'postgresql://localhost:5432/railway', NODE_ENV: 'production' },
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('--remote');
    expect(calls.opened).toHaveLength(0);
    expect(calls.created).toHaveLength(0);
  });

  it('rechaza una base local con nombre no permitido', async () => {
    const { options, calls } = fakeOptions({
      env: { DATABASE_URL: 'postgresql://localhost:5432/railway', NODE_ENV: 'development' },
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('Solo desarrollo local');
    expect(calls.opened).toHaveLength(0);
  });

  it('rechaza NODE_ENV ausente o desconocido sin --remote', async () => {
    for (const nodeEnv of [undefined, 'staging']) {
      const { options, calls } = fakeOptions({
        env: { DATABASE_URL: 'postgresql://localhost:5432/cafeteria', NODE_ENV: nodeEnv },
      });

      await expect(runCreateAdmin(options)).rejects.toThrow('development o test');
      expect(calls.opened).toHaveLength(0);
    }
  });

  it('permite el túnel loopback con --remote y exige confirmación explícita', async () => {
    const { options, calls } = fakeOptions({
      args: ['--remote'],
      env: {
        DATABASE_URL: 'postgresql://postgres:secret@127.0.0.1:4123/railway',
        NODE_ENV: 'production',
      },
    });

    await runCreateAdmin(options);

    expect(calls.confirmations).toHaveLength(1);
    expect(calls.confirmations[0]).toContain('CREAR');
    expect(calls.created).toHaveLength(1);
  });

  it('rechaza --remote cuando el destino no es loopback', async () => {
    const { options, calls } = fakeOptions({
      args: ['--remote'],
      env: {
        DATABASE_URL: 'postgresql://postgres:secret@db.example.com:5432/railway',
        NODE_ENV: 'production',
      },
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('loopback');
    expect(calls.opened).toHaveLength(0);
  });

  it('rechaza una confirmación remota incorrecta sin pedir contraseña', async () => {
    let secretReads = 0;
    const { options, calls } = fakeOptions({
      args: ['--remote'],
      env: {
        DATABASE_URL: 'postgresql://postgres:secret@localhost:4123/railway',
        NODE_ENV: 'production',
      },
      readConfirmation: async () => 'NO',
      readSecret: async () => {
        secretReads += 1;
        return 'ClaveSegura42';
      },
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('Confirmación remota');
    expect(secretReads).toBe(0);
    expect(calls.created).toHaveLength(0);
  });

  it('no modifica ni recrea un administrador existente', async () => {
    const { options, calls } = fakeOptions({
      openStore: () => ({
        findRole: async () => ({ id: 1n }),
        findUser: async () => ({ id: 2n }),
        createUser: async (data) => {
          calls.created.push(data);
        },
        disconnect: async () => {
          calls.disconnected += 1;
        },
      }),
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('ya existe');
    expect(calls.created).toHaveLength(0);
    expect(calls.disconnected).toBe(1);
  });

  it('falla cerrado sin TTY antes de pedir contraseña o abrir la base', async () => {
    let secretReads = 0;
    const { options, calls } = fakeOptions({
      stdinIsTTY: false,
      readSecret: async () => {
        secretReads += 1;
        return 'ClaveSegura42';
      },
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('TTY');
    expect(secretReads).toBe(0);
    expect(calls.opened).toHaveLength(0);
  });

  it('rechaza una contraseña fuera de rango sin calcular hash', async () => {
    const { options, calls } = fakeOptions({
      readSecret: async () => 'corta',
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('8');
    expect(calls.hashed).toHaveLength(0);
    expect(calls.created).toHaveLength(0);
  });

  it('rechaza contraseñas que no coinciden', async () => {
    let index = 0;
    const secrets = ['ClaveSegura42', 'OtraClave42'];
    const { options, calls } = fakeOptions({
      readSecret: async () => secrets[index++] ?? '',
    });

    await expect(runCreateAdmin(options)).rejects.toThrow('no coinciden');
    expect(calls.hashed).toHaveLength(0);
  });

  it('rechaza contraseñas pasadas por argumentos', async () => {
    let secretReads = 0;
    const { options, calls } = fakeOptions({
      args: ['--password=ClaveSegura42'],
      readSecret: async () => {
        secretReads += 1;
        return 'ClaveSegura42';
      },
    });

    await expect(runCreateAdmin(options)).rejects.toBeInstanceOf(AdminToolError);
    expect(secretReads).toBe(0);
    expect(calls.opened).toHaveLength(0);
  });

  it('usa Argon2id real con una contraseña verificable', async () => {
    const passwordHash = await hashAdminPassword('ClaveSegura42');
    expect(passwordHash).toMatch(/^\$argon2id\$/);
    await expect(verify(passwordHash, 'ClaveSegura42')).resolves.toBe(true);
  });
});
