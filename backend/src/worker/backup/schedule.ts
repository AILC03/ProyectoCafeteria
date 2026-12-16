export const BACKUP_SLOT_MS = 12 * 60 * 60 * 1000;
export const BACKUP_RETRY_MAX_MS = 30 * 60 * 1000;
export const DEFAULT_CATCHUP_GRACE_MS = 5 * 60 * 1000;

export function currentSlotStart(now: Date, cadenceHours: number): Date {
  const slotMs = cadenceHours * 60 * 60 * 1000;
  return new Date(Math.floor(now.getTime() / slotMs) * slotMs);
}

export function scheduledSlotKey(now: Date, cadenceHours: number): string {
  return currentSlotStart(now, cadenceHours).toISOString();
}

export function manualRequestKey(requestId: string): string {
  return `manual:${requestId.trim()}`;
}

export function scheduledJobReference(slot: Date): string {
  return `scheduled:${slot.toISOString()}`;
}

export function parseScheduledJobReference(reference: string): Date | null {
  if (!reference.startsWith('scheduled:')) return null;
  const raw = reference.slice('scheduled:'.length);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== raw) return null;
  return date;
}

/**
 * Backoff de reintentos del backup: 5, 10, 20 y 30 minutos como maximo.
 * `attempts` es el numero de intento ya reclamado (1 = primer fallo).
 */
export function backupRetryDelayMs(attempts: number): number {
  const base = 5 * 60 * 1000 * 2 ** Math.max(0, attempts - 1);
  return Math.min(BACKUP_RETRY_MAX_MS, base);
}

/**
 * Catch-up: al arrancar solo se crea el job del slot actual si aun no existe;
 * no se crean jobs por cada slot historico perdido. El dedupeKey persistente
 * evita duplicados entre reinicios y limita la recuperacion a un respaldo
 * logico por slot actual.
 */
export function catchUpSlotKey(now: Date, cadenceHours: number): string {
  return scheduledSlotKey(now, cadenceHours);
}

export function isWithinBackupWindow(
  now: Date,
  windowStartAt: Date | undefined,
  windowEndAt: Date | undefined,
): boolean {
  if (!windowStartAt || !windowEndAt) return true;
  const at = now.getTime();
  return at >= windowStartAt.getTime() && at < windowEndAt.getTime();
}

export function isSlotWithinBackupWindow(
  slot: Date,
  windowStartAt: Date | undefined,
  windowEndAt: Date | undefined,
): boolean {
  if (!windowStartAt || !windowEndAt) return true;
  const at = slot.getTime();
  return at >= windowStartAt.getTime() && at < windowEndAt.getTime();
}

export type BackupTrigger = 'manual' | 'scheduled' | 'catchup';

export type BackupTimingMetadata = {
  trigger: BackupTrigger;
  originalSlot: string | null;
  capturedAt: string;
  delayMs: number;
  omittedSlots: string[];
};

/**
 * Slots alineados a la cadencia dentro de [windowStart, currentSlot) que no
 * existen como jobs `scheduled:<slot>` en la base. Sirve para registrar los
 * slots omitidos tras una caida sin materializar instantaneas historicas.
 */
export function omittedScheduledSlots(input: {
  windowStartAt?: Date;
  currentSlot: Date;
  cadenceHours: number;
  existingReferences: Iterable<string>;
}): string[] {
  if (!input.windowStartAt) return [];
  if (!Number.isInteger(input.cadenceHours) || input.cadenceHours < 1 || input.cadenceHours > 24) {
    throw new Error('cadenceHours fuera de rango.');
  }
  const existing = new Set(input.existingReferences);
  const slotMs = input.cadenceHours * 60 * 60 * 1000;
  const start = input.windowStartAt.getTime();
  const end = input.currentSlot.getTime();
  if (end <= start) return [];
  const omitted: string[] = [];
  const first = Math.ceil(start / slotMs) * slotMs;
  for (let at = first; at < end && omitted.length < 1000; at += slotMs) {
    const reference = scheduledJobReference(new Date(at));
    if (!existing.has(reference)) omitted.push(new Date(at).toISOString());
  }
  return omitted;
}

export function backupTimingMetadata(
  reference: string,
  startedAt: Date,
  catchUpGraceMs: number = DEFAULT_CATCHUP_GRACE_MS,
  omittedSlots: string[] = [],
): BackupTimingMetadata {
  const slot = parseScheduledJobReference(reference);
  if (!slot) {
    return {
      trigger: 'manual',
      originalSlot: null,
      capturedAt: startedAt.toISOString(),
      delayMs: 0,
      omittedSlots: [],
    };
  }
  const delayMs = Math.max(0, startedAt.getTime() - slot.getTime());
  return {
    trigger: delayMs > catchUpGraceMs ? 'catchup' : 'scheduled',
    originalSlot: slot.toISOString(),
    capturedAt: startedAt.toISOString(),
    delayMs,
    omittedSlots: [...omittedSlots],
  };
}
