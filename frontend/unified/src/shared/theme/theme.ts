export type AppearancePair = { brand: string; accent: string };
export type AppearanceTheme = { client: AppearancePair; terminal: AppearancePair };

export const APPEARANCE_DEFAULTS: AppearanceTheme = {
  client: { brand: '#143D2E', accent: '#E4572E' },
  terminal: { brand: '#141815', accent: '#E4572E' },
};

const WHITE = '#FFFFFF';
const CANVAS = '#EEF0EA';

export function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  return match ? `#${match[1]!.toUpperCase()}` : null;
}

function channels(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function linear(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map(linear);
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrastRatio(first: string, second: string): number {
  const a = normalizeHex(first);
  const b = normalizeHex(second);
  if (!a || !b) return 0;
  const high = Math.max(luminance(a), luminance(b));
  const low = Math.min(luminance(a), luminance(b));
  return (high + 0.05) / (low + 0.05);
}

function mixBlack(hex: string, amount: number): string {
  const [red, green, blue] = channels(hex);
  const mix = (value: number) =>
    Math.round(value * (1 - amount))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${mix(red)}${mix(green)}${mix(blue)}`;
}

export function deriveAccessibleAccent(accent: string): string {
  const normalized = normalizeHex(accent);
  if (!normalized) return '#000000';
  for (let step = 0; step <= 100; step += 1) {
    const candidate = mixBlack(normalized, step / 100);
    if (contrastRatio(candidate, WHITE) >= 4.5 && contrastRatio(candidate, CANVAS) >= 3)
      return candidate;
  }
  return '#000000';
}

function validatePair(
  pair: AppearancePair,
  label: 'Cliente' | 'Terminal',
): { pair: AppearancePair; errors: string[] } {
  const errors: string[] = [];
  const brand = normalizeHex(pair.brand);
  const accent = normalizeHex(pair.accent);
  if (!brand) errors.push(`${label}: el color de marca debe ser HEX #RRGGBB.`);
  if (!accent) errors.push(`${label}: el color de acento debe ser HEX #RRGGBB.`);
  if (brand && contrastRatio(brand, WHITE) < 4.5)
    errors.push(`${label}: la marca no alcanza 4.5:1 sobre blanco.`);
  if (accent && contrastRatio(accent, WHITE) < 3)
    errors.push(`${label}: el acento no alcanza 3:1 sobre blanco.`);
  if (accent && (contrastRatio(deriveAccessibleAccent(accent), WHITE) < 4.5
    || contrastRatio(deriveAccessibleAccent(accent), CANVAS) < 3)) {
    errors.push(`${label}: no fue posible derivar un acento accesible.`);
  }
  return {
    pair: { brand: brand ?? pair.brand, accent: accent ?? pair.accent },
    errors,
  };
}

export function validateAppearance(input: AppearanceTheme): {
  theme: AppearanceTheme;
  errors: string[];
} {
  const client = validatePair(input.client, 'Cliente');
  const terminal = validatePair(input.terminal, 'Terminal');
  return {
    theme: { client: client.pair, terminal: terminal.pair },
    errors: [...client.errors, ...terminal.errors],
  };
}

export function themeCssVariables(theme: AppearanceTheme): Record<string, string> {
  return {
    '--ui-client-brand': theme.client.brand,
    '--ui-client-accent': theme.client.accent,
    '--ui-client-accent-strong': deriveAccessibleAccent(theme.client.accent),
    '--ui-terminal-brand': theme.terminal.brand,
    '--ui-terminal-accent': theme.terminal.accent,
    '--ui-terminal-accent-strong': deriveAccessibleAccent(theme.terminal.accent),
  };
}

export class UnverifiableThemeError extends Error {
  constructor() {
    super('El tema de la aplicación no se puede verificar.');
    this.name = 'UnverifiableThemeError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parsePair(value: unknown): AppearancePair {
  if (!isRecord(value) || !('brand' in value) || !('accent' in value)
    || Object.keys(value).length !== 2
    || normalizeHex(value.brand) === null || normalizeHex(value.accent) === null) {
    throw new UnverifiableThemeError();
  }
  return { brand: normalizeHex(value.brand)!, accent: normalizeHex(value.accent)! };
}

export function parseTheme(value: unknown): AppearanceTheme {
  if (!isRecord(value)) throw new UnverifiableThemeError();
  const data = 'data' in value ? value.data : value;
  if (!isRecord(data) || Object.keys(data).length !== 2) throw new UnverifiableThemeError();
  return { client: parsePair(data.client), terminal: parsePair(data.terminal) };
}
