import { describe, expect, it } from 'vitest';
import {
  categoryCreate,
  categoryPatch,
  preparationAreaCreate,
  preparationAreaPatch,
} from '../src/modules/catalog/admin.validation.js';
import {
  preparationPartId,
  preparationPartsQuery,
} from '../src/modules/orders/preparation.validation.js';

describe('validación de áreas de preparación', () => {
  it('normaliza nombre y rechaza vacíos o campos extra', () => {
    expect(preparationAreaCreate.parse({ name: '  Barra  ' })).toEqual({
      name: 'Barra',
      categoryIds: [],
    });
    expect(preparationAreaCreate.parse({ name: 'Barra', categoryIds: ['1', '2'] })).toEqual({
      name: 'Barra',
      categoryIds: [1n, 2n],
    });
    expect(() => preparationAreaCreate.parse({ name: '   ' })).toThrow();
    expect(() => preparationAreaCreate.parse({ name: 'Barra', extra: true })).toThrow();
    expect(preparationAreaPatch.parse({ isActive: false })).toEqual({ isActive: false });
    expect(() => preparationAreaPatch.parse({})).toThrow();
  });

  it('acepta una sola área nullable en categorías y rechaza formatos inválidos', () => {
    expect(categoryCreate.parse({ name: 'Bebidas', preparationAreaId: '12' })).toEqual({
      name: 'Bebidas',
      preparationAreaId: 12n,
    });
    expect(categoryPatch.parse({ preparationAreaId: null })).toEqual({ preparationAreaId: null });
    expect(() => categoryCreate.parse({ name: 'Bebidas', preparationAreaId: '0' })).toThrow();
    expect(() =>
      categoryCreate.parse({ name: 'Bebidas', preparationAreaId: ['1', '2'] }),
    ).toThrow();
  });

  it('exige areaId en el tablero y limita el cursor', () => {
    expect(preparationPartsQuery.parse({ areaId: '3' })).toEqual({ areaId: 3n, limit: 20 });
    expect(() => preparationPartsQuery.parse({ limit: '20' })).toThrow();
    expect(() => preparationPartsQuery.parse({ areaId: '3', extra: 'x' })).toThrow();
    expect(preparationPartId.parse('9')).toBe(9n);
  });
});
