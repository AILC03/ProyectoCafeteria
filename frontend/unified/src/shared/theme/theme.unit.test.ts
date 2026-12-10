import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_DEFAULTS,
  contrastRatio,
  deriveAccessibleAccent,
  normalizeHex,
  themeCssVariables,
  validateAppearance,
} from './theme';

describe('frontend theme rules', () => {
  it('normaliza HEX y deriva un acento accesible', () => {
    expect(normalizeHex('#e4572e')).toBe('#E4572E');
    expect(normalizeHex('#FFF')).toBeNull();
    const strong = deriveAccessibleAccent('#E4572E');
    expect(contrastRatio(strong, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(strong, '#EEF0EA')).toBeGreaterThanOrEqual(3);
  });

  it('acepta defaults y rechaza pares sin contraste', () => {
    expect(validateAppearance(APPEARANCE_DEFAULTS).errors).toEqual([]);
    const invalid = validateAppearance({
      client: { brand: '#FFF59D', accent: '#F5F5F5' },
      terminal: APPEARANCE_DEFAULTS.terminal,
    });
    expect(invalid.errors.length).toBeGreaterThanOrEqual(2);
    expect(invalid.errors.join(' ')).toContain('Cliente');
  });

  it('expone variables CSS por aplicación', () => {
    const vars = themeCssVariables(APPEARANCE_DEFAULTS);
    expect(vars['--ui-client-brand']).toBe('#143D2E');
    expect(vars['--ui-terminal-brand']).toBe('#141815');
    expect(vars['--ui-client-accent-strong']).toMatch(/^#[0-9A-F]{6}$/);
  });
});
