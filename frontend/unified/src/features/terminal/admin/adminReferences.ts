import { listAdmin, type AdminKind } from './adminApi';

/** Reference selectors must not silently stop at the first administrative page. */
export async function listAllAdmin<K extends AdminKind>(kind: K, signal?: AbortSignal, includeDeleted = false) {
  const first = await listAdmin(kind, undefined, includeDeleted, signal);
  const items = [...first.items];
  const seen = new Set<string>();
  let cursor = first.nextCursor;
  while (cursor !== null) {
    if (seen.has(cursor)) throw new TypeError('La lista no se pudo completar: cursor repetido.');
    seen.add(cursor);
    const page = await listAdmin(kind, cursor, includeDeleted, signal);
    items.push(...page.items);
    cursor = page.nextCursor;
  }
  return items;
}
