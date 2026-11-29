const SERIES_COUNT = /^(0|[1-9][0-9]*)$/;

/**
 * Conteos exactos de series/ranking (DA2-05). No se convierten a Number:
 * el contrato admite enteros sin límite práctico y deben mostrarse completos.
 */
export function formatSeriesCount(value: string): string {
  if (!SERIES_COUNT.test(value)) {
    throw new TypeError('El conteo de series no es verificable.');
  }
  return BigInt(value).toLocaleString('es-MX');
}
