import { BUSINESS_TIME_ZONE } from '../dashboard/periods';
import type { SalesSeriesBucket, SalesSeriesGranularity } from './seriesApi';

const clockFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: BUSINESS_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dayFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: BUSINESS_TIME_ZONE,
  day: '2-digit',
  month: 'short',
});

const HOUR_MS = 60 * 60 * 1000;

/**
 * Etiqueta local de un intervalo. En granularidad horaria conserva el offset
 * explícito para distinguir las horas repetidas del cambio de horario.
 */
export function seriesBucketLabel(
  localStart: string,
  granularity: SalesSeriesGranularity = 'hour',
): string {
  const date = new Date(localStart);
  if (!Number.isFinite(date.getTime())) return localStart;
  if (granularity === 'day') return dayFormat.format(date);
  const offset = /([+-]\d{2}:\d{2})$/.exec(localStart)?.[1];
  const clock = clockFormat.format(date);
  return offset === undefined ? clock : `${clock} (UTC${offset})`;
}

/** Clave civil sin offset: dos intervalos con la misma clave son horas repetidas. */
export function bucketCivilKey(localStart: string): string {
  return localStart.slice(0, 16);
}

export function repeatedHourKeys(buckets: readonly SalesSeriesBucket[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const bucket of buckets) {
    const key = bucketCivilKey(bucket.localStart);
    if (seen.has(key)) repeated.add(key);
    else seen.add(key);
  }
  return repeated;
}

export function bucketDurationHours(bucket: SalesSeriesBucket): number {
  return (Date.parse(bucket.end) - Date.parse(bucket.start)) / HOUR_MS;
}

/**
 * Nota exacta del intervalo: cobertura parcial, hora repetida, cambio de
 * horario o intervalo sin ventas. Se muestra junto a los datos plegados.
 */
export function seriesBucketNote(
  bucket: SalesSeriesBucket,
  granularity: SalesSeriesGranularity,
  repeated: ReadonlySet<string>,
): string {
  const notes: string[] = [];
  if (bucket.partial) notes.push('Parcial');
  if (granularity === 'hour' && repeated.has(bucketCivilKey(bucket.localStart))) {
    notes.push('Hora repetida');
  }
  if (granularity === 'day' && bucketDurationHours(bucket) !== 24) {
    notes.push('Cambio de horario');
  }
  if (bucket.ticketCount === '0') notes.push('Sin ventas');
  return notes.length === 0 ? 'Completo' : notes.join(' · ');
}
