import { MAX_PERIOD_MS } from '../dashboard/periods';

/**
 * Navegación administrativa por secciones (DA2-01).
 *
 * Solo transporta selección y filtros no sensibles. No consulta datos, no
 * valida negocio y no sustituye las guardas de rol del backend.
 */

export const ADMIN_SECTION_PARAM = 'vista';

export type AdminSpaceId = 'inicio' | 'ventas' | 'productos' | 'categorias' | 'caja';

export type AdminSection = {
  id: string;
  label: string;
};

export type AdminSpaceDefinition = {
  id: AdminSpaceId;
  path: string;
  /** Nombre accesible del selector de secciones. */
  navLabel: string;
  sections: readonly AdminSection[];
  defaultSection: string;
};

export const ADMIN_SPACES: Record<AdminSpaceId, AdminSpaceDefinition> = {
  inicio: {
    id: 'inicio',
    path: '/terminal/administracion',
    navLabel: 'Secciones de Inicio',
    sections: [
      { id: 'resumen', label: 'Resumen' },
      { id: 'ventas', label: 'Ventas' },
      { id: 'productos', label: 'Productos' },
      { id: 'categorias', label: 'Categorías' },
    ],
    defaultSection: 'resumen',
  },
  ventas: {
    id: 'ventas',
    path: '/terminal/administracion/ventas',
    navLabel: 'Secciones de ventas',
    sections: [
      { id: 'historial', label: 'Historial' },
      { id: 'analitica', label: 'Analítica' },
    ],
    defaultSection: 'historial',
  },
  productos: {
    id: 'productos',
    path: '/terminal/administracion/catalogo',
    navLabel: 'Secciones de productos',
    sections: [
      { id: 'catalogo', label: 'Catálogo' },
      { id: 'ranking', label: 'Ranking' },
      { id: 'sin-movimiento', label: 'Sin movimiento' },
    ],
    defaultSection: 'catalogo',
  },
  categorias: {
    id: 'categorias',
    path: '/terminal/administracion/categorias',
    navLabel: 'Secciones de categorías',
    sections: [
      { id: 'catalogo', label: 'Catálogo' },
      { id: 'participacion', label: 'Participación' },
    ],
    defaultSection: 'catalogo',
  },
  caja: {
    id: 'caja',
    path: '/terminal/administracion/caja',
    navLabel: 'Secciones de caja',
    sections: [
      { id: 'historial', label: 'Historial de caja' },
      { id: 'turno', label: 'Caja del turno' },
    ],
    defaultSection: 'historial',
  },
};

export type AdminMethod = 'CASH' | 'STRIPE';
export type AdminMetric = 'units' | 'amount' | 'tickets';
export type AdminRankingDirection = 'top' | 'bottom';
export type AdminGranularity = 'hour' | 'day';
export type AdminTop = '5' | '10' | '20';

export const ADMIN_METHODS: readonly AdminMethod[] = ['CASH', 'STRIPE'];
export const ADMIN_METRICS: readonly AdminMetric[] = ['units', 'amount', 'tickets'];
export const ADMIN_DIRECTIONS: readonly AdminRankingDirection[] = ['top', 'bottom'];
export const ADMIN_GRANULARITIES: readonly AdminGranularity[] = ['hour', 'day'];
export const ADMIN_TOPS: readonly AdminTop[] = ['5', '10', '20'];

export type AdminFilters = {
  from?: string;
  to?: string;
  method?: AdminMethod;
  metric?: AdminMetric;
  direction?: AdminRankingDirection;
  granularity?: AdminGranularity;
  top?: AdminTop;
};

export type AdminSectionResolution = {
  section: string;
  /** `vista` presente pero fuera de la allowlist del espacio. */
  invalid: boolean;
};

export type AdminFilterResolution = {
  filters: AdminFilters;
  error: string | null;
};

const MIN_FROM_MS = Date.parse('2000-01-01T08:00:00.000Z');
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function paramsFrom(search: string | URLSearchParams): URLSearchParams {
  return typeof search === 'string' ? new URLSearchParams(search) : search;
}

/**
 * Resuelve la sección activa. Una sección ausente o vacía usa la de entrada;
 * una sección desconocida también, marcando `invalid` para normalizar la URL.
 */
export function resolveAdminSection(
  space: AdminSpaceDefinition,
  search: string | URLSearchParams,
): AdminSectionResolution {
  const params = paramsFrom(search);
  const values = params.getAll(ADMIN_SECTION_PARAM);
  if (values.length === 0) return { section: space.defaultSection, invalid: false };
  if (values.length > 1) return { section: space.defaultSection, invalid: true };
  const value = values[0];
  if (value === '' || !space.sections.some((section) => section.id === value)) {
    return { section: space.defaultSection, invalid: true };
  }
  return { section: value, invalid: false };
}

/** URL canónica de una sección; la sección de entrada no añade parámetro. */
export function adminSectionHref(space: AdminSpaceDefinition, sectionId: string): string {
  if (sectionId === space.defaultSection) return space.path;
  return `${space.path}?${new URLSearchParams({ [ADMIN_SECTION_PARAM]: sectionId }).toString()}`;
}

function oneOf<T extends string>(
  params: URLSearchParams,
  key: string,
  allowed: readonly T[],
): { value?: T; error: boolean } {
  const values = params.getAll(key);
  if (values.length === 0) return { error: false };
  if (values.length > 1) return { error: true };
  const value = values[0];
  return allowed.includes(value as T) ? { value: value as T, error: false } : { error: true };
}

/**
 * Valida los filtros analíticos permitidos en URL. No rechaza parámetros ajenos
 * (otras superficies pueden usarlos), pero nunca los reenvía al construir enlaces.
 */
export function parseAdminFilters(search: string | URLSearchParams): AdminFilterResolution {
  const params = paramsFrom(search);
  const filters: AdminFilters = {};
  let error: string | null = null;

  const from = params.getAll('from');
  const to = params.getAll('to');
  if (from.length > 1 || to.length > 1) {
    error = 'El rango del periodo no es válido.';
  } else if (from.length === 1 || to.length === 1) {
    const fromValue = from[0];
    const toValue = to[0];
    if (from.length !== to.length || fromValue === undefined || toValue === undefined) {
      error = 'El rango del periodo está incompleto.';
    } else if (!UTC_INSTANT.test(fromValue) || !UTC_INSTANT.test(toValue)) {
      error = 'El rango del periodo no es válido.';
    } else {
      const fromMs = Date.parse(fromValue);
      const toMs = Date.parse(toValue);
      if (
        !Number.isFinite(fromMs) ||
        !Number.isFinite(toMs) ||
        fromMs < MIN_FROM_MS ||
        fromMs >= toMs ||
        toMs - fromMs > MAX_PERIOD_MS
      ) {
        error = 'El rango del periodo no es válido.';
      } else {
        filters.from = fromValue;
        filters.to = toValue;
      }
    }
  }

  const method = oneOf(params, 'method', ADMIN_METHODS);
  const metric = oneOf(params, 'metric', ADMIN_METRICS);
  const direction = oneOf(params, 'direction', ADMIN_DIRECTIONS);
  const granularity = oneOf(params, 'granularity', ADMIN_GRANULARITIES);
  const top = oneOf(params, 'top', ADMIN_TOPS);
  if ([method, metric, direction, granularity, top].some((result) => result.error)) {
    error = 'Los filtros de la vista no son válidos.';
  }

  if (error === null) {
    if (method.value !== undefined) filters.method = method.value;
    if (metric.value !== undefined) filters.metric = metric.value;
    if (direction.value !== undefined) filters.direction = direction.value;
    if (granularity.value !== undefined) filters.granularity = granularity.value;
    if (top.value !== undefined) filters.top = top.value;
  }

  return { filters, error };
}

/** Construye un enlace administrativo con sección y filtros ya validados. */
export function buildAdminHref(
  space: AdminSpaceDefinition,
  sectionId: string,
  filters: AdminFilters = {},
): string {
  const params = new URLSearchParams();
  if (sectionId !== space.defaultSection) params.set(ADMIN_SECTION_PARAM, sectionId);
  if (filters.from !== undefined && filters.to !== undefined) {
    params.set('from', filters.from);
    params.set('to', filters.to);
  }
  if (filters.method !== undefined) params.set('method', filters.method);
  if (filters.metric !== undefined) params.set('metric', filters.metric);
  if (filters.direction !== undefined) params.set('direction', filters.direction);
  if (filters.granularity !== undefined) params.set('granularity', filters.granularity);
  if (filters.top !== undefined) params.set('top', filters.top);
  const query = params.toString();
  return query === '' ? space.path : `${space.path}?${query}`;
}

export type AdminContextSnapshot = {
  section: string;
  filters: AdminFilters;
};

/**
 * Contexto mínimo en memoria de la sesión activa. No persiste payloads,
 * cursores ni datos privados y se descarta al salir del área administrativa.
 */
const contextBySpace = new Map<AdminSpaceId, AdminContextSnapshot>();

export function rememberAdminContext(spaceId: AdminSpaceId, snapshot: AdminContextSnapshot): void {
  contextBySpace.set(spaceId, {
    section: snapshot.section,
    filters: { ...snapshot.filters },
  });
}

export function readAdminContext(spaceId: AdminSpaceId): AdminContextSnapshot | null {
  const stored = contextBySpace.get(spaceId);
  if (stored === undefined) return null;
  return { section: stored.section, filters: { ...stored.filters } };
}

/** `undefined` limpia todo el contexto (cambio de actor, logout o salida). */
export function clearAdminContext(spaceId?: AdminSpaceId): void {
  if (spaceId === undefined) contextBySpace.clear();
  else contextBySpace.delete(spaceId);
}
