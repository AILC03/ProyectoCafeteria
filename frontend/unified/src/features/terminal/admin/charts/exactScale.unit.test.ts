import { describe, expect, test } from 'vitest';
import { donutArcs, exactInteger, maxExact, scaledLength } from './exactScale';

describe('exactInteger', () => {
  test('acepta enteros no negativos y rechaza el resto', () => {
    expect(exactInteger('0')).toBe(0n);
    expect(exactInteger('9007199254740993')).toBe(9007199254740993n);
    expect(() => exactInteger('-1')).toThrow(TypeError);
    expect(() => exactInteger('1.5')).toThrow(TypeError);
    expect(() => exactInteger('01')).toThrow(TypeError);
    expect(() => exactInteger('')).toThrow(TypeError);
  });
});

describe('maxExact', () => {
  test('compara sin pasar por Number', () => {
    expect(maxExact(['1', '9007199254740993', '9007199254740992'])).toBe('9007199254740993');
    expect(maxExact([])).toBe('0');
    expect(maxExact(['0', '0'])).toBe('0');
  });
});

describe('scaledLength', () => {
  test('escala desde cero y acota el máximo', () => {
    expect(scaledLength('0', '100', 200)).toBe(0);
    expect(scaledLength('50', '100', 200)).toBe(100);
    expect(scaledLength('100', '100', 200)).toBe(200);
  });

  test('nunca divide entre cero ni sale del rango', () => {
    expect(scaledLength('5', '0', 200)).toBe(0);
    expect(scaledLength('1', '3', 10)).toBeCloseTo(3.333, 3);
    expect(scaledLength('999999999999999999999', '3', 10)).toBe(10);
  });

  test('mantiene un mínimo visible con magnitudes muy dispares', () => {
    expect(scaledLength('1', '9007199254740993', 200)).toBe(0);
    const tiny = scaledLength('1', '9007199254740993', 200, 2);
    expect(tiny).toBe(2);
    expect(scaledLength('0', '9007199254740993', 200, 2)).toBe(0);
  });

  test('longitudes inválidas producen 0', () => {
    expect(scaledLength('1', '2', 0)).toBe(0);
    expect(scaledLength('1', '2', Number.NaN)).toBe(0);
  });
});

describe('donutArcs', () => {
  test('las longitudes suman exactamente la circunferencia', () => {
    const circumference = 2 * Math.PI * 60;
    const arcs = donutArcs(['1', '1', '1'], circumference);
    const total = arcs.reduce((sum, arc) => sum + arc.length, 0);
    expect(total).toBe(circumference);
    expect(arcs[0]!.start).toBe(0);
    expect(arcs[1]!.start).toBeCloseTo(arcs[0]!.length, 9);
    expect(arcs[2]!.start).toBeCloseTo(arcs[0]!.length + arcs[1]!.length, 9);
  });

  test('una sola magnitud ocupa toda la circunferencia', () => {
    const circumference = 100;
    expect(donutArcs(['42'], circumference)).toEqual([{ start: 0, length: 100 }]);
  });

  test('los ceros no ocupan espacio', () => {
    const arcs = donutArcs(['0', '5', '0'], 100);
    expect(arcs[0]).toEqual({ start: 0, length: 0 });
    expect(arcs[1]!.length).toBe(100);
    expect(arcs[2]!.length).toBe(0);
  });

  test('total cero devuelve arcos vacíos sin dividir entre cero', () => {
    expect(donutArcs(['0', '0'], 100)).toEqual([
      { start: 0, length: 0 },
      { start: 0, length: 0 },
    ]);
  });

  test('rechaza circunferencias inválidas', () => {
    expect(() => donutArcs(['1'], 0)).toThrow(TypeError);
    expect(() => donutArcs(['1'], Number.NaN)).toThrow(TypeError);
  });
});
