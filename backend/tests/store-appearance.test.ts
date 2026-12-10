import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_DEFAULTS,
  contrastRatio,
  deriveAccessibleAccent,
  normalizeHex,
  validateAppearance,
} from '../src/modules/store/store.appearance.js';

describe('store appearance: HEX y defaults', () => {
  it('normaliza solo HEX de seis dígitos', () => {
    expect(normalizeHex('  #e4572e  ')).toBe('#E4572E');
    expect(normalizeHex('#143d2e')).toBe('#143D2E');
    for (const value of [null, undefined, '', '#FFF', 'E4572E', '#GGGGGG', '#1234567', 123])
      expect(normalizeHex(value)).toBeNull();
  });

  it('los defaults aprobados son válidos y conservan la paleta actual', () => {
    expect(APPEARANCE_DEFAULTS).toEqual({
      client: { brand: '#143D2E', accent: '#E4572E' },
      terminal: { brand: '#141815', accent: '#E4572E' },
    });
    expect(validateAppearance(APPEARANCE_DEFAULTS)).toEqual({
      theme: APPEARANCE_DEFAULTS,
      errors: [],
    });
  });
});

describe('store appearance: contraste por usos reales', () => {
  it('calcula contraste y deriva un acento legible para botones', () => {
    expect(contrastRatio('#143D2E', '#FFFFFF')).toBeGreaterThan(7);
    expect(contrastRatio('#E4572E', '#FFFFFF')).toBeGreaterThan(3);
    const strong = deriveAccessibleAccent('#E4572E');
    expect(strong).toMatch(/^#[0-9A-F]{6}$/);
    expect(contrastRatio(strong, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  it('rechaza marca clara y acento sin contraste decorativo', () => {
    const result = validateAppearance({
      client: { brand: '#FFF59D', accent: '#F5F5F5' },
      terminal: APPEARANCE_DEFAULTS.terminal,
    });
    expect(result.errors).toHaveLength(2);
    expect(result.errors.join(' ')).toContain('Cliente');
    expect(result.errors.join(' ')).toContain('marca');
    expect(result.errors.join(' ')).toContain('acento');
  });

  it('identifica el par de Terminal sin mezclar los errores', () => {
    const result = validateAppearance({
      client: APPEARANCE_DEFAULTS.client,
      terminal: { brand: '#FFFFFF', accent: '#E4572E' },
    });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('Terminal');
    expect(result.errors[0]).toContain('marca');
  });
});
