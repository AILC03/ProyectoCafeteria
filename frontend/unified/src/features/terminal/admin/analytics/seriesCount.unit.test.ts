import { describe, expect, test } from 'vitest';
import { formatSeriesCount } from './seriesCount';

describe('formatSeriesCount', () => {
  test('formatea conteos exactos sin pasar por Number', () => {
    expect(formatSeriesCount('0')).toBe('0');
    expect(formatSeriesCount('9007199254740993')).toBe(
      BigInt('9007199254740993').toLocaleString('es-MX'),
    );
    expect(formatSeriesCount('123456789012345678901')).toBe(
      BigInt('123456789012345678901').toLocaleString('es-MX'),
    );
  });

  test('rechaza valores no verificables', () => {
    expect(() => formatSeriesCount('1.5')).toThrow(/no es verificable/);
    expect(() => formatSeriesCount('-1')).toThrow(/no es verificable/);
    expect(() => formatSeriesCount('01')).toThrow(/no es verificable/);
  });
});
