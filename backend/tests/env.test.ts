import { describe, expect, it } from 'vitest';
import { parseEnvironment } from '../src/config/env.js';

describe('configuración', () => {
  it('rechaza URL malformada sin exponer valor', () => {
    expect(() => parseEnvironment({ DATABASE_URL: 'INVALID_PRIVATE_VALUE' })).toThrow(
      'Configuración inválida en: DATABASE_URL',
    );
  });
  it('CORS exige origen HTTP sin path ni credenciales', () => {
    expect(() =>
      parseEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        FRONTEND_ORIGIN: 'http://localhost:5173/path',
      }),
    ).toThrow('FRONTEND_ORIGIN');
  });
  it('acepta PostgreSQL y usa pools API/worker iniciales', () => {
    const environment = parseEnvironment({ DATABASE_URL: 'postgresql://localhost/test' });
    expect(environment.PORT).toBe(3000);
    expect(environment.API_DATABASE_POOL_MAX).toBe(5);
    expect(environment.WORKER_DATABASE_POOL_MAX).toBe(2);
  });
  it('acepta pools configurados y rechaza límites inválidos', () => {
    const environment = parseEnvironment({
      DATABASE_URL: 'postgresql://localhost/test',
      API_DATABASE_POOL_MAX: '6',
      WORKER_DATABASE_POOL_MAX: '3',
    });
    expect(environment.API_DATABASE_POOL_MAX).toBe(6);
    expect(environment.WORKER_DATABASE_POOL_MAX).toBe(3);
    expect(() =>
      parseEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        API_DATABASE_POOL_MAX: '0',
      }),
    ).toThrow('API_DATABASE_POOL_MAX');
    expect(() =>
      parseEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        WORKER_DATABASE_POOL_MAX: '21',
      }),
    ).toThrow('WORKER_DATABASE_POOL_MAX');
  });
  it('rechaza otro motor sin mostrar secretos', () => {
    expect(() => parseEnvironment({ DATABASE_URL: 'mysql://user:secret@localhost/test' })).toThrow(
      'Configuración inválida en: DATABASE_URL',
    );
  });
  it('rechaza puerto inválido', () => {
    expect(() =>
      parseEnvironment({ PORT: '0', DATABASE_URL: 'postgresql://localhost/test' }),
    ).toThrow('PORT');
  });
});
