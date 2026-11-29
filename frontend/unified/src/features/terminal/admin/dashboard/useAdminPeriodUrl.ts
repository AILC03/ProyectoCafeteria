import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  parseAdminFilters,
  readAdminContext,
  rememberAdminContext,
  resolveAdminSection,
  type AdminFilters,
  type AdminSpaceDefinition,
} from '../navigation/adminSections';
import {
  useDashboardPeriodFilter,
  type DashboardPeriodFilter,
  type SummaryMethod,
} from './periodFilter';

export type AdminPeriodUrlFilter = DashboardPeriodFilter & {
  /** Filtros validados presentes en la URL para módulos y enlaces. */
  urlFilters: AdminFilters;
  /** Escribe filtros de módulo (métrica, top, dirección…) sin recargar. */
  setFilters: (next: Partial<AdminFilters>) => void;
};

/**
 * Filtro de periodo respaldado por la URL (DA2-02/B2).
 *
 * `from`, `to` y `method` se escriben con `replace` para que recargar,
 * compartir el enlace y Atrás/Adelante conserven el contexto. Si la URL no
 * trae filtros al entrar por el menú, se recupera el contexto de la sesión.
 */
export function useAdminPeriodUrl(
  space: AdminSpaceDefinition,
  now: () => Date,
): AdminPeriodUrlFilter {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseAdminFilters(searchParams), [searchParams]);

  const initial = useMemo(() => {
    const hasUrlFilters =
      parsed.error === null &&
      (parsed.filters.from !== undefined ||
        parsed.filters.to !== undefined ||
        parsed.filters.method !== undefined);
    const source = hasUrlFilters
      ? parsed.filters
      : readAdminContext(space.id)?.filters ?? {};
    return {
      from: source.from,
      to: source.to,
      method: (source.method ?? 'ALL') as SummaryMethod,
    };
    // Solo se usa al montar: la URL y `hydrate` gobiernan los cambios posteriores.
     
  }, []);

  const filter = useDashboardPeriodFilter(now, initial);
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const searchRef = useRef(searchParams);
  searchRef.current = searchParams;

  // URL -> estado (Atrás/Adelante, enlace con filtros o normalización).
  useEffect(() => {
    const next = parseAdminFilters(searchParams);
    if (next.error !== null) return;
    if (next.filters.from === undefined || next.filters.to === undefined) return;
    const current = filterRef.current;
    if (
      current.period.from === next.filters.from &&
      current.period.to === next.filters.to &&
      current.method === (next.filters.method ?? 'ALL')
    ) {
      return;
    }
    current.hydrate({
      from: next.filters.from,
      to: next.filters.to,
      method: next.filters.method,
    });
  }, [searchParams]);

  // Estado -> URL + contexto de sesión.
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.set('from', filter.period.from);
    next.set('to', filter.period.to);
    if (filter.method === 'ALL') next.delete('method');
    else next.set('method', filter.method);
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    const latest = parseAdminFilters(next);
    rememberAdminContext(space.id, {
      section: resolveAdminSection(space, next).section,
      filters: latest.error === null ? latest.filters : {},
    });
  }, [filter.period.from, filter.period.to, filter.method, searchParams, setSearchParams, space]);

  function setFilters(next: Partial<AdminFilters>): void {
    const params = new URLSearchParams(searchRef.current);
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined) params.delete(key);
      else params.set(key, value);
    }
    setSearchParams(params, { replace: true });
  }

  return {
    ...filter,
    urlFilters: parsed.error === null ? parsed.filters : {},
    setFilters,
  };
}
