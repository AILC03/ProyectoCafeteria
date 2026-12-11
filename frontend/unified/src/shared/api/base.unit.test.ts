import { describe, expect, it } from 'vitest';
import { resolveApiBase } from './base';

describe('base de API same-origin', () => {
  it('en producción ignora cualquier override absoluto', () => {
    expect(
      resolveApiBase({
        PROD: true,
        VITE_API_BASE_URL: 'https://cafeteria-production.up.railway.app/api/v1',
      }),
    ).toBe('/api/v1');
    expect(resolveApiBase({ PROD: true, VITE_API_BASE_URL: '' })).toBe('/api/v1');
  });

  it('en desarrollo conserva el proxy local y normaliza la barra final', () => {
    expect(resolveApiBase({ PROD: false, VITE_API_BASE_URL: '/api/v1/' })).toBe('/api/v1');
    expect(resolveApiBase({ PROD: false, VITE_API_BASE_URL: 'http://localhost:3000/api/v1//' })).toBe(
      'http://localhost:3000/api/v1',
    );
    expect(resolveApiBase({ PROD: false })).toBe('/api/v1');
  });
});
