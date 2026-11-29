import { describe, expect, test } from 'vitest';
import {
  ADMIN_SPACES,
  adminSectionHref,
  buildAdminHref,
  clearAdminContext,
  parseAdminFilters,
  readAdminContext,
  rememberAdminContext,
  resolveAdminSection,
} from './adminSections';

const caja = ADMIN_SPACES.caja;
const inicio = ADMIN_SPACES.inicio;

describe('resolveAdminSection', () => {
  test('sin parámetro usa la sección de entrada', () => {
    expect(resolveAdminSection(caja, '')).toEqual({ section: 'historial', invalid: false });
    expect(resolveAdminSection(inicio, '?method=CASH')).toEqual({
      section: 'resumen',
      invalid: false,
    });
  });

  test('acepta solo secciones de la allowlist del espacio', () => {
    expect(resolveAdminSection(caja, '?vista=turno')).toEqual({ section: 'turno', invalid: false });
    expect(resolveAdminSection(caja, '?vista=resumen')).toEqual({
      section: 'historial',
      invalid: true,
    });
    expect(resolveAdminSection(inicio, '?vista=turno')).toEqual({
      section: 'resumen',
      invalid: true,
    });
  });

  test('marca vacío o repetido como inválido', () => {
    expect(resolveAdminSection(caja, '?vista=')).toEqual({
      section: 'historial',
      invalid: true,
    });
    expect(resolveAdminSection(caja, '?vista=turno&vista=turno')).toEqual({
      section: 'historial',
      invalid: true,
    });
  });
});

describe('adminSectionHref / buildAdminHref', () => {
  test('omite la sección de entrada', () => {
    expect(adminSectionHref(caja, 'historial')).toBe('/terminal/administracion/caja');
    expect(adminSectionHref(caja, 'turno')).toBe('/terminal/administracion/caja?vista=turno');
  });

  test('solo serializa filtros definidos y en orden estable', () => {
    const href = buildAdminHref(caja, 'turno', {
      from: '2026-11-01T07:00:00.000Z',
      to: '2026-11-02T07:00:00.000Z',
      method: 'CASH',
      metric: 'units',
      top: '10',
    });
    expect(href).toBe(
      '/terminal/administracion/caja?vista=turno&from=2026-11-01T07%3A00%3A00.000Z&to=2026-11-02T07%3A00%3A00.000Z&method=CASH&metric=units&top=10',
    );
    expect(new URLSearchParams(href.split('?')[1]).get('method')).toBe('CASH');
  });

  test('sin filtros devuelve la ruta base', () => {
    expect(buildAdminHref(caja, 'historial')).toBe('/terminal/administracion/caja');
  });
});

describe('parseAdminFilters', () => {
  test('acepta filtros válidos y descarta ajenos', () => {
    const { filters, error } = parseAdminFilters(
      '?vista=turno&from=2026-11-01T07:00:00.000Z&to=2026-11-02T07:00:00.000Z&method=STRIPE&metric=amount&direction=bottom&granularity=hour&top=20&otro=1',
    );
    expect(error).toBeNull();
    expect(filters).toEqual({
      from: '2026-11-01T07:00:00.000Z',
      to: '2026-11-02T07:00:00.000Z',
      method: 'STRIPE',
      metric: 'amount',
      direction: 'bottom',
      granularity: 'hour',
      top: '20',
    });
  });

  test('rechaza rangos incompletos, desordenados, fuera de límite o no UTC', () => {
    expect(parseAdminFilters('?from=2026-11-01T07:00:00.000Z').error).toMatch(/incompleto/);
    expect(
      parseAdminFilters('?from=2026-11-02T07:00:00.000Z&to=2026-11-01T07:00:00.000Z').error,
    ).toMatch(/no es válido/);
    expect(
      parseAdminFilters('?from=1999-01-01T07:00:00.000Z&to=1999-01-02T07:00:00.000Z').error,
    ).toMatch(/no es válido/);
    expect(
      parseAdminFilters('?from=2026-11-01T07:00:00-08:00&to=2026-11-02T07:00:00.000Z').error,
    ).toMatch(/no es válido/);
    expect(
      parseAdminFilters('?from=2026-01-01T07:00:00.000Z&to=2027-06-01T07:00:00.000Z').error,
    ).toMatch(/no es válido/);
  });

  test('rechaza valores fuera de allowlist sin descartarlos en silencio', () => {
    expect(parseAdminFilters('?method=EFECTIVO').error).toMatch(/no son válidos/);
    expect(parseAdminFilters('?top=7').error).toMatch(/no son válidos/);
    expect(parseAdminFilters('?metric=units&metric=amount').error).toMatch(/no son válidos/);
  });

  test('sin filtros devuelve un objeto vacío sin error', () => {
    expect(parseAdminFilters('')).toEqual({ filters: {}, error: null });
  });
});

describe('contexto en memoria', () => {
  test('guarda, copia y limpia por espacio o globalmente', () => {
    rememberAdminContext('caja', { section: 'turno', filters: { method: 'CASH' } });
    const stored = readAdminContext('caja');
    expect(stored).toEqual({ section: 'turno', filters: { method: 'CASH' } });
    stored!.filters.method = 'STRIPE';
    expect(readAdminContext('caja')).toEqual({ section: 'turno', filters: { method: 'CASH' } });

    clearAdminContext('caja');
    expect(readAdminContext('caja')).toBeNull();

    rememberAdminContext('inicio', { section: 'resumen', filters: {} });
    rememberAdminContext('caja', { section: 'historial', filters: {} });
    clearAdminContext();
    expect(readAdminContext('inicio')).toBeNull();
    expect(readAdminContext('caja')).toBeNull();
  });
});
