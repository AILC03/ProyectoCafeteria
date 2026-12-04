const EXACT_INTEGER = /^(0|[1-9][0-9]*)$/;

/**
 * Escalado geométrico de las gráficas (DA2-03).
 *
 * Trabaja con cadenas enteras y BigInt: nunca convierte un importe, conteo o ID
 * completo a `Number`. Solo el resultado geométrico (una longitud acotada) es
 * numérico, y siempre dentro de `[0, length]`.
 */
export function exactInteger(value: string): bigint {
  if (typeof value !== 'string' || !EXACT_INTEGER.test(value)) {
    throw new TypeError('El valor de la gráfica no es un entero exacto.');
  }
  return BigInt(value);
}

export function maxExact(values: readonly string[]): string {
  let max = 0n;
  for (const value of values) {
    const parsed = exactInteger(value);
    if (parsed > max) max = parsed;
  }
  return max.toString();
}

/** Longitud proporcional desde cero; máximo y valores grandes quedan acotados. */
export function scaledLength(
  value: string,
  max: string,
  length: number,
  /** Piso de visibilidad para magnitudes no nulas; no altera el dato mostrado. */
  minVisible = 0,
): number {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const part = exactInteger(value);
  const total = exactInteger(max);
  if (part === 0n || total === 0n) return 0;
  if (part >= total) return length;
  const milli = BigInt(Math.round(length * 1000));
  const scaled = Number((part * milli) / total) / 1000;
  if (scaled > 0) return scaled;
  return minVisible > 0 && Number.isFinite(minVisible) ? Math.min(minVisible, length) : 0;
}

export type DonutArc = {
  /** Desplazamiento inicial sobre la circunferencia. */
  start: number;
  length: number;
};

/**
 * Arcos acumulados de una dona. Las fronteras se calculan con aritmética entera
 * para que la suma de longitudes sea exactamente la circunferencia y no queden
 * huecos por redondeo independiente.
 */
export function donutArcs(values: readonly string[], circumference: number): DonutArc[] {
  if (!Number.isFinite(circumference) || circumference <= 0) {
    throw new TypeError('La circunferencia de la dona no es válida.');
  }
  const totals = values.map(exactInteger);
  const total = totals.reduce((sum, value) => sum + value, 0n);
  if (total === 0n) return totals.map(() => ({ start: 0, length: 0 }));

  const milli = BigInt(Math.round(circumference * 1_000_000));
  let cumulative = 0n;
  let previousBoundary = 0;
  const arcs = totals.map((value) => {
    cumulative += value;
    const boundary = Number((cumulative * milli) / total) / 1_000_000;
    const start = previousBoundary;
    previousBoundary = boundary;
    return { start, length: boundary - start };
  });

  // El último segmento con magnitud absorbe el residuo de redondeo para que la
  // suma sea exactamente la circunferencia y no quede un hueco visible.
  let last = -1;
  for (let index = arcs.length - 1; index >= 0; index -= 1) {
    if (arcs[index]!.length > 0) {
      last = index;
      break;
    }
  }
  if (last >= 0) arcs[last]!.length = circumference - arcs[last]!.start;
  return arcs;
}
