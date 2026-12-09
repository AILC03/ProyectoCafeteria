export type TipoReporte =
  | 'ventas'
  | 'productos'
  | 'categorias'
  | 'pedidos'
  | 'clientes'
  | 'caja'
  | 'personal';

export const LISTA_REPORTES_ORDEN: readonly TipoReporte[] = [
  'ventas',
  'productos',
  'categorias',
  'pedidos',
  'clientes',
  'caja',
  'personal',
];

export type CoincidenciaTexto = 'contiene' | 'empieza' | 'exacto';
export type PeriodoRapido =
  | ''
  | 'hoy'
  | 'ayer'
  | 'esta_semana'
  | 'semana_pasada'
  | 'ultimos_7'
  | 'ultimos_15'
  | 'ultimos_30'
  | 'ultimos_90'
  | 'este_mes'
  | 'mes_anterior'
  | 'este_anio'
  | 'personalizado';

export type CompararCon = 'ninguno' | 'periodo_anterior' | 'anio_anterior';
export type TopNValor = 'todos' | '5' | '10' | '20' | '50' | '100';

export interface OpcionItem {
  value: string;
  label: string;
}

export interface RangoNumerico {
  min: string;
  max: string;
}

export interface RangoFechas {
  desde: string;
  hasta: string;
}

export interface RangoHoras {
  desde: string;
  hasta: string;
}

export type TipoControlFiltro =
  | 'select'
  | 'searchable_select'
  | 'multiselect'
  | 'searchable_multiselect'
  | 'boolean'
  | 'number_range'
  | 'date_range'
  | 'hour_range'
  | 'text';

export interface EstadoFiltrosReporte {
  busqueda: string;
  buscarEn: string;
  coincidencia: CoincidenciaTexto;
  excluirTexto: string;
  periodoRapido: PeriodoRapido;
  desde: string;
  hasta: string;
  anio: string;
  meses: string[];
  diasSemana: string[];
  principal: string[];
  avanzados: Record<string, unknown>;
}

export interface OpcionesPdf {
  tituloPersonalizado: string;
  notas: string;
  incluirIndicadores: boolean;
  incluirGrafica: boolean;
  incluirDesglose: boolean;
  incluirDetalle: boolean;
  tamanoPapel: 'letter' | 'legal';
  orientacion: 'auto' | 'portrait' | 'landscape';
  incluirHojaFiltros: boolean;
  incluirGraficaExcel: boolean;
}

export const OPCIONES_PDF_DEFAULT: OpcionesPdf = {
  tituloPersonalizado: '',
  notas: '',
  incluirIndicadores: true,
  incluirGrafica: true,
  incluirDesglose: true,
  incluirDetalle: true,
  tamanoPapel: 'letter',
  orientacion: 'portrait',
  incluirHojaFiltros: true,
  incluirGraficaExcel: true,
};

export interface ConfiguracionGuardadaReporte {
  id: string;
  nombre: string;
  tipoReporte: TipoReporte;
  filtros: EstadoFiltrosReporte;
  ordenPrincipal: string;
  ordenPrincipalDir: 'asc' | 'desc';
  ordenSecundario: string;
  ordenSecundarioDir: 'asc' | 'desc';
  agruparPor: string;
  topN: TopNValor;
  graficaPor: string;
  columnasVisibles: string[];
  compararCon: CompararCon;
  opcionesPdf: OpcionesPdf;
}

export interface WorkspaceCatalogs {
  categories: Array<{
    id: string;
    name: string;
    isActive: boolean;
    createdAt: string;
    productCount: string;
  }>;
  products: Array<{
    id: string;
    name: string;
    categoryId: string;
    categoryName: string;
    basePriceCents: string;
    isAvailable: boolean;
    createdAt: string;
  }>;
  customers: Array<{
    id: string;
    name: string;
    customerNumber: string | null;
    phone: string | null;
    isActive: boolean;
    createdAt: string;
  }>;
  staff: Array<{
    id: string;
    name: string;
    username: string | null;
    role: string;
    isActive: boolean;
    createdAt: string;
  }>;
  cashSessions: Array<{
    id: string;
    employeeName: string;
    closedByName: string | null;
    openedAt: string;
    closedAt: string | null;
    openingAmountCents: string;
    expectedCashCents: string | null;
    countedCashCents: string | null;
    differenceCents: string | null;
    exceptionalCloseReason: string | null;
  }>;
  orders: Array<{
    id: string;
    folio: string;
    status: string;
    source: string;
    paymentMethod: string;
    totalCents: string;
    customerId: string | null;
    customerName: string;
    staffId: string | null;
    staffName: string;
    createdAt: string;
    prepSeconds: string | null;
  }>;
  sales: Array<{
    id: string;
    saleNumber: string;
    orderId: string;
    folio: string;
    soldAt: string;
    method: string;
    source: string;
    orderStatus: string;
    totalCents: string;
    unitsSold: string;
    customerId: string | null;
    customerName: string;
    cashierId: string | null;
    cashierName: string;
    ticketItems: string;
    items: Array<{
      productId: string;
      categoryId: string;
      quantity: number;
      lineTotalCents: string;
    }>;
  }>;
}

export const EMPTY_WORKSPACE_CATALOGS: WorkspaceCatalogs = {
  categories: [],
  products: [],
  customers: [],
  staff: [],
  cashSessions: [],
  orders: [],
  sales: [],
};

export type FilaEnriquecida = Record<string, unknown> & { id: string };

export interface ColumnaDefinicion {
  id: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortType?: 'text' | 'number' | 'date';
  totalTipo?: 'sum_currency' | 'sum_number' | 'count';
  isCurrency?: boolean;
  getRaw: (row: FilaEnriquecida) => string | number | null | undefined;
  format?: (row: FilaEnriquecida) => string;
}

export interface DefinicionFiltroAvanzado {
  id: string;
  label: string;
  grupo: string;
  tipo: TipoControlFiltro;
  isCurrency?: boolean;
  placeholder?: string;
  opciones?: OpcionItem[];
  opcionesKey?: string;
  match: (row: FilaEnriquecida, val: unknown) => boolean;
}

export interface RawSlice {
  nombre: string;
  cantidad: number;
  monto?: number;
  valor: number;
}

export interface SliceGrafica extends RawSlice {
  porcentaje: number;
  color: string;
}

export interface OpcionGraficaDef {
  id: string;
  label: string;
  usaColoresEstado: boolean;
  medida: 'cantidad' | 'monto' | 'cantidad_y_monto';
  construir: (rows: FilaEnriquecida[]) => RawSlice[];
}

export interface IndicadorReporte {
  id: string;
  label: string;
  valorNumerico: number;
  valorFormateado: string;
}

export interface GrupoDetalle {
  titulo: string;
  filas: FilaEnriquecida[];
  subtotales?: string[];
}

export interface EtiquetaFiltroActivo {
  key: string;
  grupo: string;
  etiqueta: string;
  valor: string;
  onRemove: () => void;
}

export interface ConfigReporteAvanzado {
  id: TipoReporte;
  label: string;
  fileSlug: string;
  tieneFecha: boolean;
  esAgregadoPorPeriodo?: boolean;
  permiteTopN?: boolean;
  permiteColumnas?: boolean;
  permiteComparar?: boolean;
  campoFecha?: string;
  camposBusqueda: OpcionItem[];
  placeholderBuscador: string;
  desplegablePrincipal?: {
    label: string;
    multiple: boolean;
    opciones?: OpcionItem[];
    opcionesKey?: string;
    match: (row: FilaEnriquecida, valores: string[]) => boolean;
  };
  grupos: string[];
  filtrosAvanzados: DefinicionFiltroAvanzado[];
  columnas: ColumnaDefinicion[];
  opcionesAgrupar: Array<{ id: string; label: string; getKey: (row: FilaEnriquecida) => string }>;
  opcionesGrafica: OpcionGraficaDef[];
  calcularIndicadores: (rows: FilaEnriquecida[]) => IndicadorReporte[];
}

export const OPCIONES_PERIODO_RAPIDO: OpcionItem[] = [
  { value: '', label: 'Todo el historial' },
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
  { value: 'esta_semana', label: 'Esta semana' },
  { value: 'semana_pasada', label: 'Semana pasada' },
  { value: 'ultimos_7', label: 'Últimos 7 días' },
  { value: 'ultimos_15', label: 'Últimos 15 días' },
  { value: 'ultimos_30', label: 'Últimos 30 días' },
  { value: 'ultimos_90', label: 'Últimos 90 días' },
  { value: 'este_mes', label: 'Este mes' },
  { value: 'mes_anterior', label: 'Mes anterior' },
  { value: 'este_anio', label: 'Este año' },
  { value: 'personalizado', label: 'Personalizado' },
];

export const OPCIONES_MESES: OpcionItem[] = [
  { value: '0', label: 'Enero' },
  { value: '1', label: 'Febrero' },
  { value: '2', label: 'Marzo' },
  { value: '3', label: 'Abril' },
  { value: '4', label: 'Mayo' },
  { value: '5', label: 'Junio' },
  { value: '6', label: 'Julio' },
  { value: '7', label: 'Agosto' },
  { value: '8', label: 'Septiembre' },
  { value: '9', label: 'Octubre' },
  { value: '10', label: 'Noviembre' },
  { value: '11', label: 'Diciembre' },
];

export const OPCIONES_DIAS_SEMANA: OpcionItem[] = [
  { value: '1', label: 'Lunes' },
  { value: '2', label: 'Martes' },
  { value: '3', label: 'Miércoles' },
  { value: '4', label: 'Jueves' },
  { value: '5', label: 'Viernes' },
  { value: '6', label: 'Sábado' },
  { value: '0', label: 'Domingo' },
];

export const OPCIONES_HORAS: OpcionItem[] = Array.from({ length: 24 }, (_, h) => ({
  value: String(h),
  label: `${String(h).padStart(2, '0')}:00`,
}));

export function formatearMonedaMXN(pesos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pesos);
}

export function formatearNumero(n: number): string {
  return new Intl.NumberFormat('es-MX').format(n);
}

export function formatearFecha(val: string | Date): string {
  const d = typeof val === 'string' ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short' }).format(d);
}

export function formatearFechaHora(val: string | Date): string {
  const d = typeof val === 'string' ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function fmtYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function calcularRangoPeriodoRapido(periodo: PeriodoRapido): { desde: string; hasta: string } {
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  const shiftDays = (base: Date, delta: number) => {
    const c = new Date(base.getTime());
    c.setDate(c.getDate() + delta);
    return c;
  };
  switch (periodo) {
    case 'hoy':
      return { desde: fmtYmd(hoy), hasta: fmtYmd(hoy) };
    case 'ayer': {
      const a = shiftDays(hoy, -1);
      return { desde: fmtYmd(a), hasta: fmtYmd(a) };
    }
    case 'esta_semana': {
      const dow = (hoy.getDay() + 6) % 7;
      return { desde: fmtYmd(shiftDays(hoy, -dow)), hasta: fmtYmd(hoy) };
    }
    case 'semana_pasada': {
      const dow = (hoy.getDay() + 6) % 7;
      const ini = shiftDays(hoy, -dow - 7);
      return { desde: fmtYmd(ini), hasta: fmtYmd(shiftDays(ini, 6)) };
    }
    case 'ultimos_7':
      return { desde: fmtYmd(shiftDays(hoy, -6)), hasta: fmtYmd(hoy) };
    case 'ultimos_15':
      return { desde: fmtYmd(shiftDays(hoy, -14)), hasta: fmtYmd(hoy) };
    case 'ultimos_30':
      return { desde: fmtYmd(shiftDays(hoy, -29)), hasta: fmtYmd(hoy) };
    case 'ultimos_90':
      return { desde: fmtYmd(shiftDays(hoy, -89)), hasta: fmtYmd(hoy) };
    case 'este_mes':
      return { desde: fmtYmd(new Date(y, m, 1)), hasta: fmtYmd(new Date(y, m + 1, 0)) };
    case 'mes_anterior':
      return { desde: fmtYmd(new Date(y, m - 1, 1)), hasta: fmtYmd(new Date(y, m, 0)) };
    case 'este_anio':
      return { desde: `${y}-01-01`, hasta: `${y}-12-31` };
    default:
      return { desde: '', hasta: '' };
  }
}

export function calcularRangoComparacion(
  desde: string,
  hasta: string,
  modo: CompararCon,
): { desde: string; hasta: string; label: string } | null {
  if (modo === 'ninguno' || !desde || !hasta || hasta < desde) return null;
  const [y1, m1, d1] = desde.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = hasta.split('-').map(Number) as [number, number, number];
  const f1 = new Date(y1, m1 - 1, d1, 12, 0, 0);
  const f2 = new Date(y2, m2 - 1, d2, 12, 0, 0);

  if (modo === 'anio_anterior') {
    const c1 = new Date(y1 - 1, m1 - 1, d1, 12, 0, 0);
    const c2 = new Date(y2 - 1, m2 - 1, d2, 12, 0, 0);
    return {
      desde: fmtYmd(c1),
      hasta: fmtYmd(c2),
      label: `Mismo periodo año anterior (${formatearFecha(c1)} a ${formatearFecha(c2)})`,
    };
  }
  const diffDays = Math.max(1, Math.round((f2.getTime() - f1.getTime()) / 86400000) + 1);
  const c2 = new Date(f1.getTime());
  c2.setDate(c2.getDate() - 1);
  const c1 = new Date(c2.getTime());
  c1.setDate(c1.getDate() - (diffDays - 1));
  return {
    desde: fmtYmd(c1),
    hasta: fmtYmd(c2),
    label: `Periodo anterior (${formatearFecha(c1)} a ${formatearFecha(c2)})`,
  };
}

export function crearEstadoFiltrosInicial(_tipo: TipoReporte): EstadoFiltrosReporte {
  return {
    busqueda: '',
    buscarEn: 'todos',
    coincidencia: 'contiene',
    excluirTexto: '',
    periodoRapido: '',
    desde: '',
    hasta: '',
    anio: '',
    meses: [],
    diasSemana: [],
    principal: [],
    avanzados: {},
  };
}

function matchTexto(valor: unknown, termino: string, modo: CoincidenciaTexto = 'contiene'): boolean {
  const q = normalizar(termino);
  if (!q) return true;
  const v = normalizar(String(valor ?? ''));
  if (!v) return false;
  if (modo === 'empieza') return v.startsWith(q);
  if (modo === 'exacto') return v === q;
  return v.includes(q);
}

function matchNumeroRango(valor: unknown, rango: unknown): boolean {
  const r = rango as RangoNumerico | undefined;
  if (!r || (!r.min.trim() && !r.max.trim())) return true;
  const min = r.min.trim() !== '' ? Number(r.min) : null;
  const max = r.max.trim() !== '' ? Number(r.max) : null;
  if (min !== null && max !== null && min > max) return true;
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return false;
  const n = Number(valor);
  if (min !== null && n < min) return false;
  if (max !== null && n > max) return false;
  return true;
}

function matchFechaRango(valor: unknown, rango: unknown): boolean {
  const r = rango as RangoFechas | undefined;
  if (!r || (!r.desde && !r.hasta)) return true;
  if (r.desde && r.hasta && r.hasta < r.desde) return true;
  if (!valor) return false;
  const f = new Date(String(valor));
  const ts = f.getTime();
  if (Number.isNaN(ts)) return false;
  if (r.desde) {
    const [y, m, d] = r.desde.split('-').map(Number) as [number, number, number];
    if (ts < new Date(y, m - 1, d, 0, 0, 0, 0).getTime()) return false;
  }
  if (r.hasta) {
    const [y, m, d] = r.hasta.split('-').map(Number) as [number, number, number];
    if (ts > new Date(y, m - 1, d, 23, 59, 59, 999).getTime()) return false;
  }
  return true;
}

function matchHoraRango(horaVal: unknown, rango: unknown): boolean {
  const r = rango as RangoHoras | undefined;
  if (!r || (!r.desde && !r.hasta)) return true;
  const h1 = r.desde !== '' ? Number(r.desde) : null;
  const h2 = r.hasta !== '' ? Number(r.hasta) : null;
  if (h1 !== null && h2 !== null && h1 > h2) return true;
  if (horaVal === null || horaVal === undefined) return false;
  const h = Number(horaVal);
  if (h1 !== null && h < h1) return false;
  if (h2 !== null && h > h2) return false;
  return true;
}

function matchBool(valor: unknown, filtro: unknown): boolean {
  const f = String(filtro || '');
  if (!f) return true;
  return f === 'si' ? Boolean(valor) : !Boolean(valor);
}

function matchMulti(valor: unknown, seleccionados: unknown): boolean {
  const arr = Array.isArray(seleccionados) ? (seleccionados as string[]) : [];
  if (arr.length === 0) return true;
  if (Array.isArray(valor)) return (valor as string[]).some((v) => arr.includes(String(v)));
  return arr.includes(String(valor ?? ''));
}

function matchSelect(valor: unknown, seleccionado: unknown): boolean {
  const s = String(seleccionado || '');
  if (!s) return true;
  if (Array.isArray(valor)) return (valor as string[]).includes(s);
  return String(valor ?? '') === s;
}

export function esValorFiltroActivo(val: unknown): boolean {
  if (val === null || val === undefined || val === '') return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') {
    const obj = val as Record<string, string>;
    return Object.values(obj).some((v) => String(v ?? '').trim() !== '');
  }
  return true;
}

export function construirFilasEnriquecidas(
  tipo: TipoReporte,
  cat: WorkspaceCatalogs,
  periodoDesde = '',
  periodoHasta = '',
  anio = '',
  meses: string[] = [],
  diasSemana: string[] = [],
): FilaEnriquecida[] {
  const enPeriodo = (iso: string) => {
    if (!matchFechaRango(iso, { desde: periodoDesde, hasta: periodoHasta })) return false;
    if (anio || meses.length > 0 || diasSemana.length > 0) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return false;
      if (anio && String(d.getFullYear()) !== anio) return false;
      if (meses.length > 0 && !meses.includes(String(d.getMonth()))) return false;
      if (diasSemana.length > 0 && !diasSemana.includes(String(d.getDay()))) return false;
    }
    return true;
  };

  const prodUnits = new Map<string, number>();
  const prodCents = new Map<string, number>();
  const catUnits = new Map<string, number>();
  const catCents = new Map<string, number>();
  const custOrders = new Map<string, number>();
  const custUnits = new Map<string, number>();
  const custPesos = new Map<string, number>();
  const custLast = new Map<string, string>();
  const staffTickets = new Map<string, number>();
  const staffCash = new Map<string, number>();
  const staffStripe = new Map<string, number>();

  for (const s of cat.sales) {
    if (!enPeriodo(s.soldAt)) continue;
    const pesos = Number(s.totalCents) / 100;
    const units = Number(s.unitsSold);
    if (s.customerId) {
      custOrders.set(s.customerId, (custOrders.get(s.customerId) || 0) + 1);
      custUnits.set(s.customerId, (custUnits.get(s.customerId) || 0) + units);
      custPesos.set(s.customerId, (custPesos.get(s.customerId) || 0) + pesos);
      const prev = custLast.get(s.customerId);
      if (!prev || s.soldAt > prev) custLast.set(s.customerId, s.soldAt);
    }
    if (s.cashierId) {
      staffTickets.set(s.cashierId, (staffTickets.get(s.cashierId) || 0) + 1);
      if (s.method === 'CASH') staffCash.set(s.cashierId, (staffCash.get(s.cashierId) || 0) + pesos);
      else staffStripe.set(s.cashierId, (staffStripe.get(s.cashierId) || 0) + pesos);
    }
    for (const item of s.items) {
      prodUnits.set(item.productId, (prodUnits.get(item.productId) || 0) + item.quantity);
      prodCents.set(item.productId, (prodCents.get(item.productId) || 0) + Number(item.lineTotalCents) / 100);
      if (item.categoryId) {
        catUnits.set(item.categoryId, (catUnits.get(item.categoryId) || 0) + item.quantity);
        catCents.set(item.categoryId, (catCents.get(item.categoryId) || 0) + Number(item.lineTotalCents) / 100);
      }
    }
  }

  switch (tipo) {
    case 'ventas':
      return cat.sales.map((s) => {
        const d = new Date(s.soldAt);
        return {
          ...s,
          importePesos: Number(s.totalCents) / 100,
          unitsNum: Number(s.unitsSold),
          hora: d.getHours(),
          methodLabel: s.method === 'CASH' ? 'Efectivo' : 'Tarjeta (Stripe)',
          sourceLabel: s.source === 'MOBILE' ? 'App Móvil' : 'Caja (POS)',
          esRegistrado: Boolean(s.customerId),
        };
      });

    case 'productos':
      return cat.products.map((p) => {
        const vendidas = prodUnits.get(p.id) || 0;
        const importe = prodCents.get(p.id) || 0;
        return {
          ...p,
          precioPesos: Number(p.basePriceCents) / 100,
          unidadesVendidas: vendidas,
          importeVendido: importe,
          conVentas: vendidas > 0,
          disponibleLabel: p.isAvailable ? 'Disponible' : 'Agotado',
        };
      });

    case 'categorias':
      return cat.categories.map((c) => {
        const vendidas = catUnits.get(c.id) || 0;
        const importe = catCents.get(c.id) || 0;
        return {
          ...c,
          productCountNum: Number(c.productCount),
          unidadesVendidas: vendidas,
          importeVendido: importe,
          estadoLabel: c.isActive ? 'Activa' : 'Inactiva',
        };
      });

    case 'pedidos':
      return cat.orders.map((o) => {
        const d = new Date(o.createdAt);
        const prepMin = o.prepSeconds !== null ? Math.round((Number(o.prepSeconds) / 60) * 10) / 10 : null;
        return {
          ...o,
          importePesos: Number(o.totalCents) / 100,
          prepMin,
          hora: d.getHours(),
          sourceLabel: o.source === 'MOBILE' ? 'App Móvil' : 'Caja (POS)',
          methodLabel: o.paymentMethod === 'CASH' ? 'Efectivo' : 'Tarjeta',
        };
      });

    case 'clientes':
      return cat.customers.map((cu) => {
        const ords = custOrders.get(cu.id) || 0;
        const units = custUnits.get(cu.id) || 0;
        const gasto = custPesos.get(cu.id) || 0;
        return {
          ...cu,
          customerNumberLabel: cu.customerNumber || '—',
          phoneLabel: cu.phone || '—',
          ordenesPeriodo: ords,
          unidadesPeriodo: units,
          gastoPeriodo: gasto,
          conCompras: ords > 0,
          recurrente: ords > 1,
          ultimaCompra: custLast.get(cu.id) || null,
          estadoLabel: cu.isActive ? 'Activo' : 'Inactivo',
        };
      });

    case 'caja':
      return cat.cashSessions.map((cs) => {
        const d = new Date(cs.openedAt);
        const fondo = Number(cs.openingAmountCents) / 100;
        const esperado = cs.expectedCashCents !== null ? Number(cs.expectedCashCents) / 100 : null;
        const contado = cs.countedCashCents !== null ? Number(cs.countedCashCents) / 100 : null;
        const diff = cs.differenceCents !== null ? Number(cs.differenceCents) / 100 : null;
        const diffEstado =
          diff === null ? 'abierta' : diff === 0 ? 'cuadrada' : diff < 0 ? 'faltante' : 'sobrante';
        return {
          ...cs,
          hora: d.getHours(),
          fondoPesos: fondo,
          esperadoPesos: esperado,
          contadoPesos: contado,
          diferenciaPesos: diff,
          cerrada: cs.closedAt !== null,
          estadoCaja: cs.closedAt !== null ? 'Cerrada' : 'Abierta',
          diffEstado,
        };
      });

    case 'personal':
      return cat.staff.map((st) => {
        const tickets = staffTickets.get(st.id) || 0;
        const efvo = staffCash.get(st.id) || 0;
        const tarj = staffStripe.get(st.id) || 0;
        const total = efvo + tarj;
        return {
          ...st,
          usernameLabel: st.username || '—',
          ticketsCobrados: tickets,
          efectivoPesos: efvo,
          tarjetaPesos: tarj,
          totalCobrado: total,
          ticketPromedio: tickets > 0 ? total / tickets : 0,
          conCobros: tickets > 0,
          estadoLabel: st.isActive ? 'Activo' : 'Inactivo',
        };
      });
  }
}

export function validarRangosFiltros(
  tipo: TipoReporte,
  filtros: EstadoFiltrosReporte,
): Record<string, string> {
  const errores: Record<string, string> = {};
  const cfg = CONFIG_REPORTES_AVANZADOS[tipo];
  if (cfg.tieneFecha && filtros.desde && filtros.hasta && filtros.hasta < filtros.desde) {
    errores.__fecha_base__ = 'La fecha final no puede ser menor a la inicial.';
  }
  for (const f of cfg.filtrosAvanzados) {
    const val = filtros.avanzados[f.id];
    if (f.tipo === 'number_range' && val) {
      const r = val as RangoNumerico;
      if (r.min.trim() !== '' && r.max.trim() !== '' && Number(r.min) > Number(r.max)) {
        errores[f.id] = 'El mínimo no puede superar al máximo.';
      }
    } else if (f.tipo === 'date_range' && val) {
      const r = val as RangoFechas;
      if (r.desde && r.hasta && r.hasta < r.desde) {
        errores[f.id] = 'La fecha final no puede ser menor a la inicial.';
      }
    } else if (f.tipo === 'hour_range' && val) {
      const r = val as RangoHoras;
      if (r.desde !== '' && r.hasta !== '' && Number(r.desde) > Number(r.hasta)) {
        errores[f.id] = 'La hora inicial no puede superar a la final.';
      }
    }
  }
  return errores;
}

export function filtrarFilasReporte(
  tipo: TipoReporte,
  filas: FilaEnriquecida[],
  filtros: EstadoFiltrosReporte,
  errores: Record<string, string>,
): FilaEnriquecida[] {
  const cfg = CONFIG_REPORTES_AVANZADOS[tipo];
  const busca = filtros.busqueda.trim();
  const excluye = filtros.excluirTexto.trim();

  return filas.filter((row) => {
    if (busca) {
      if (filtros.buscarEn === 'todos') {
        const hay = cfg.camposBusqueda
          .filter((c) => c.value !== 'todos')
          .some((c) => matchTexto(row[c.value], busca, filtros.coincidencia));
        if (!hay) return false;
      } else if (!matchTexto(row[filtros.buscarEn], busca, filtros.coincidencia)) {
        return false;
      }
    }

    if (excluye) {
      const hayExcl = cfg.camposBusqueda
        .filter((c) => c.value !== 'todos')
        .some((c) => matchTexto(row[c.value], excluye, 'contiene'));
      if (hayExcl) return false;
    }

    if (cfg.desplegablePrincipal && filtros.principal.length > 0) {
      if (!cfg.desplegablePrincipal.match(row, filtros.principal)) return false;
    }

    if (cfg.tieneFecha && !cfg.esAgregadoPorPeriodo && !errores.__fecha_base__) {
      const campo = cfg.campoFecha || '';
      const rawDate = row[campo];
      if ((filtros.desde || filtros.hasta) && !matchFechaRango(rawDate, { desde: filtros.desde, hasta: filtros.hasta })) {
        return false;
      }
      if (filtros.anio || filtros.meses.length > 0 || filtros.diasSemana.length > 0) {
        if (!rawDate) return false;
        const d = new Date(String(rawDate));
        if (Number.isNaN(d.getTime())) return false;
        if (filtros.anio && String(d.getFullYear()) !== filtros.anio) return false;
        if (filtros.meses.length > 0 && !filtros.meses.includes(String(d.getMonth()))) return false;
        if (filtros.diasSemana.length > 0 && !filtros.diasSemana.includes(String(d.getDay()))) return false;
      }
    }

    for (const f of cfg.filtrosAvanzados) {
      if (errores[f.id]) continue;
      const val = filtros.avanzados[f.id];
      if (!esValorFiltroActivo(val)) continue;
      if (!f.match(row, val)) return false;
    }

    return true;
  });
}

export function ordenarFilasReporte(
  filas: FilaEnriquecida[],
  columnas: ColumnaDefinicion[],
  ord1: string,
  dir1: 'asc' | 'desc',
  ord2: string,
  dir2: 'asc' | 'desc',
): FilaEnriquecida[] {
  if (!ord1) return filas;
  const col1 = columnas.find((c) => c.id === ord1);
  const col2 = ord2 ? columnas.find((c) => c.id === ord2) : undefined;
  if (!col1) return filas;

  const cmp = (a: FilaEnriquecida, b: FilaEnriquecida, col: ColumnaDefinicion, dir: 'asc' | 'desc') => {
    const va = col.getRaw(a);
    const vb = col.getRaw(b);
    let res = 0;
    if (col.sortType === 'number') {
      res = (Number(va) || 0) - (Number(vb) || 0);
    } else if (col.sortType === 'date') {
      res = (va ? new Date(String(va)).getTime() : 0) - (vb ? new Date(String(vb)).getTime() : 0);
    } else {
      res = String(va ?? '').localeCompare(String(vb ?? ''), 'es');
    }
    return dir === 'asc' ? res : -res;
  };

  return [...filas].sort((a, b) => {
    const r1 = cmp(a, b, col1, dir1);
    if (r1 !== 0 || !col2) return r1;
    return cmp(a, b, col2, dir2);
  });
}

export function calcularFilaTotales(
  filas: FilaEnriquecida[],
  columnas: ColumnaDefinicion[],
): string[] | undefined {
  if (filas.length === 0 || !columnas.some((c) => c.totalTipo)) return undefined;
  return columnas.map((col, idx) => {
    if (idx === 0 && !col.totalTipo) return `Totales (${filas.length})`;
    if (!col.totalTipo) return '';
    if (col.totalTipo === 'count') return formatearNumero(filas.length);
    const sum = filas.reduce((acc, r) => acc + (Number(col.getRaw(r)) || 0), 0);
    return col.totalTipo === 'sum_currency' ? formatearMonedaMXN(sum) : formatearNumero(sum);
  });
}

export function agruparFilasDetalle(
  filas: FilaEnriquecida[],
  cfg: ConfigReporteAvanzado,
  agruparPor: string,
  columnasVisibles: ColumnaDefinicion[],
): GrupoDetalle[] {
  if (!agruparPor) return [];
  const def = cfg.opcionesAgrupar.find((g) => g.id === agruparPor);
  if (!def) return [];
  const map = new Map<string, FilaEnriquecida[]>();
  for (const r of filas) {
    const key = def.getKey(r) || 'Sin dato';
    const arr = map.get(key) || [];
    arr.push(r);
    map.set(key, arr);
  }
  return Array.from(map.entries()).map(([titulo, grpFilas]) => ({
    titulo,
    filas: grpFilas,
    subtotales: calcularFilaTotales(grpFilas, columnasVisibles),
  }));
}

const SLICE_PALETTE = ['#1D4ED8', '#0F766E', '#0369A1', '#7C3AED', '#B45309', '#475569', '#94A3B8'];
const STATUS_COLORS: Record<string, string> = {
  Listo: '#10B981',
  Activa: '#10B981',
  Activo: '#10B981',
  Disponible: '#10B981',
  Cuadrada: '#10B981',
  Efectivo: '#0F766E',
  'En preparación': '#2563EB',
  'Tarjeta (Stripe)': '#2563EB',
  Tarjeta: '#2563EB',
  'Pendiente de pago': '#F59E0B',
  Abierta: '#F59E0B',
  Agotado: '#EF4444',
  Expirada: '#EF4444',
  Faltante: '#EF4444',
  Inactiva: '#94A3B8',
  Inactivo: '#94A3B8',
};

export function agruparTop6(raw: RawSlice[], usaColoresEstado: boolean): SliceGrafica[] {
  const valid = raw.filter((s) => s.valor > 0).sort((a, b) => b.valor - a.valor);
  if (valid.length === 0) return [];
  const top = valid.slice(0, 6);
  const rest = valid.slice(6);
  if (rest.length > 0) {
    top.push({
      nombre: 'Otros',
      cantidad: rest.reduce((a, b) => a + b.cantidad, 0),
      monto: rest.reduce((a, b) => a + (b.monto || 0), 0),
      valor: rest.reduce((a, b) => a + b.valor, 0),
    });
  }
  const total = top.reduce((a, b) => a + b.valor, 0);
  return top.map((s, idx) => ({
    ...s,
    porcentaje: total > 0 ? (s.valor / total) * 100 : 0,
    color:
      (usaColoresEstado && STATUS_COLORS[s.nombre]) ||
      SLICE_PALETTE[idx % SLICE_PALETTE.length]!,
  }));
}

function groupSlices(
  rows: FilaEnriquecida[],
  getKey: (r: FilaEnriquecida) => string,
  getAmount?: (r: FilaEnriquecida) => number,
): RawSlice[] {
  const map = new Map<string, { cantidad: number; monto: number }>();
  for (const r of rows) {
    const k = getKey(r) || 'Sin dato';
    const cur = map.get(k) || { cantidad: 0, monto: 0 };
    cur.cantidad += 1;
    cur.monto += getAmount ? getAmount(r) : 0;
    map.set(k, cur);
  }
  return Array.from(map.entries()).map(([nombre, v]) => ({
    nombre,
    cantidad: v.cantidad,
    monto: v.monto,
    valor: getAmount ? v.monto : v.cantidad,
  }));
}

export const CONFIG_REPORTES_AVANZADOS: Record<TipoReporte, ConfigReporteAvanzado> = {
  ventas: {
    id: 'ventas',
    label: 'Ventas',
    fileSlug: 'Ventas',
    tieneFecha: true,
    permiteColumnas: true,
    permiteComparar: true,
    campoFecha: 'soldAt',
    camposBusqueda: [
      { value: 'todos', label: 'Todos los campos' },
      { value: 'saleNumber', label: 'No. Venta' },
      { value: 'folio', label: 'Folio orden' },
      { value: 'customerName', label: 'Cliente' },
      { value: 'cashierName', label: 'Cajero' },
      { value: 'ticketItems', label: 'Artículos' },
    ],
    placeholderBuscador: 'Buscar por venta, folio, cliente, cajero o producto…',
    desplegablePrincipal: {
      label: 'Método de pago',
      multiple: true,
      opciones: [
        { value: 'CASH', label: 'Efectivo' },
        { value: 'STRIPE', label: 'Tarjeta (Stripe)' },
      ],
      match: (r, vals) => matchMulti(r.method, vals),
    },
    grupos: ['Canal y Pago', 'Personal y Cliente', 'Importes y Horario'],
    filtrosAvanzados: [
      {
        id: 'source',
        label: 'Canal de venta',
        grupo: 'Canal y Pago',
        tipo: 'select',
        opciones: [
          { value: 'CASHIER', label: 'Caja (POS)' },
          { value: 'MOBILE', label: 'App Móvil' },
        ],
        match: (r, v) => matchSelect(r.source, v),
      },
      {
        id: 'cashierId',
        label: 'Cajero / Staff',
        grupo: 'Personal y Cliente',
        tipo: 'searchable_select',
        opcionesKey: 'cajeros',
        match: (r, v) => matchSelect(r.cashierId, v),
      },
      {
        id: 'esRegistrado',
        label: 'Cliente registrado',
        grupo: 'Personal y Cliente',
        tipo: 'boolean',
        match: (r, v) => matchBool(r.esRegistrado, v),
      },
      {
        id: 'importePesos',
        label: 'Importe',
        grupo: 'Importes y Horario',
        tipo: 'number_range',
        isCurrency: true,
        match: (r, v) => matchNumeroRango(r.importePesos, v),
      },
      {
        id: 'hora',
        label: 'Horario de venta',
        grupo: 'Importes y Horario',
        tipo: 'hour_range',
        match: (r, v) => matchHoraRango(r.hora, v),
      },
    ],
    columnas: [
      { id: 'saleNumber', header: 'No. Venta', sortType: 'text', getRaw: (r) => String(r.saleNumber ?? '') },
      { id: 'folio', header: 'Folio', sortType: 'text', getRaw: (r) => String(r.folio ?? '') },
      { id: 'soldAt', header: 'Fecha y hora', sortType: 'date', getRaw: (r) => String(r.soldAt ?? ''), format: (r) => formatearFechaHora(String(r.soldAt ?? '')) },
      { id: 'methodLabel', header: 'Método', sortType: 'text', getRaw: (r) => String(r.methodLabel ?? '') },
      { id: 'sourceLabel', header: 'Canal', sortType: 'text', getRaw: (r) => String(r.sourceLabel ?? '') },
      { id: 'cashierName', header: 'Cajero', sortType: 'text', getRaw: (r) => String(r.cashierName ?? '') },
      { id: 'customerName', header: 'Cliente', sortType: 'text', getRaw: (r) => String(r.customerName ?? '') },
      { id: 'unitsNum', header: 'Unidades', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.unitsNum ?? 0), format: (r) => formatearNumero(Number(r.unitsNum ?? 0)) },
      { id: 'importePesos', header: 'Importe', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.importePesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.importePesos ?? 0)) },
      { id: 'ticketItems', header: 'Artículos', sortType: 'text', getRaw: (r) => String(r.ticketItems ?? '') },
    ],
    opcionesAgrupar: [
      { id: 'methodLabel', label: 'Método de pago', getKey: (r) => String(r.methodLabel ?? '') },
      { id: 'sourceLabel', label: 'Canal de venta', getKey: (r) => String(r.sourceLabel ?? '') },
      { id: 'cashierName', label: 'Cajero', getKey: (r) => String(r.cashierName ?? '') },
    ],
    opcionesGrafica: [
      { id: 'method', label: 'Por método de pago (MXN)', usaColoresEstado: true, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.methodLabel), (r) => Number(r.importePesos || 0)) },
      { id: 'source', label: 'Por canal de venta (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.sourceLabel), (r) => Number(r.importePesos || 0)) },
      { id: 'cashier', label: 'Por cajero (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.cashierName), (r) => Number(r.importePesos || 0)) },
    ],
    calcularIndicadores: (rows) => {
      const total = rows.reduce((s, r) => s + Number(r.importePesos || 0), 0);
      const units = rows.reduce((s, r) => s + Number(r.unitsNum || 0), 0);
      const avg = rows.length > 0 ? total / rows.length : 0;
      return [
        { id: 'tickets', label: 'Tickets', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'total', label: 'Ventas brutas', valorNumerico: total, valorFormateado: formatearMonedaMXN(total) },
        { id: 'avg', label: 'Ticket promedio', valorNumerico: avg, valorFormateado: formatearMonedaMXN(avg) },
        { id: 'units', label: 'Unidades', valorNumerico: units, valorFormateado: formatearNumero(units) },
      ];
    },
  },

  productos: {
    id: 'productos',
    label: 'Productos',
    fileSlug: 'Productos',
    tieneFecha: true,
    esAgregadoPorPeriodo: true,
    permiteTopN: true,
    permiteComparar: true,
    camposBusqueda: [
      { value: 'todos', label: 'Todos los campos' },
      { value: 'name', label: 'Producto' },
      { value: 'categoryName', label: 'Categoría' },
    ],
    placeholderBuscador: 'Buscar por nombre de producto o categoría…',
    desplegablePrincipal: {
      label: 'Categorías',
      multiple: true,
      opcionesKey: 'categorias',
      match: (r, vals) => matchMulti(r.categoryId, vals),
    },
    grupos: ['Disponibilidad y Ventas', 'Precios'],
    filtrosAvanzados: [
      { id: 'isAvailable', label: 'Disponible', grupo: 'Disponibilidad y Ventas', tipo: 'boolean', match: (r, v) => matchBool(r.isAvailable, v) },
      { id: 'conVentas', label: 'Con ventas en periodo', grupo: 'Disponibilidad y Ventas', tipo: 'boolean', match: (r, v) => matchBool(r.conVentas, v) },
      { id: 'precioPesos', label: 'Precio base', grupo: 'Precios', tipo: 'number_range', isCurrency: true, match: (r, v) => matchNumeroRango(r.precioPesos, v) },
      { id: 'unidadesVendidas', label: 'Unidades vendidas', grupo: 'Disponibilidad y Ventas', tipo: 'number_range', match: (r, v) => matchNumeroRango(r.unidadesVendidas, v) },
    ],
    columnas: [
      { id: 'name', header: 'Producto', sortType: 'text', getRaw: (r) => String(r.name ?? '') },
      { id: 'categoryName', header: 'Categoría', sortType: 'text', getRaw: (r) => String(r.categoryName ?? '') },
      { id: 'disponibleLabel', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.disponibleLabel ?? '') },
      { id: 'precioPesos', header: 'Precio base', align: 'right', sortType: 'number', isCurrency: true, getRaw: (r) => Number(r.precioPesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.precioPesos ?? 0)) },
      { id: 'unidadesVendidas', header: 'Unidades vendidas', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.unidadesVendidas ?? 0), format: (r) => formatearNumero(Number(r.unidadesVendidas ?? 0)) },
      { id: 'importeVendido', header: 'Importe vendido', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.importeVendido ?? 0), format: (r) => formatearMonedaMXN(Number(r.importeVendido ?? 0)) },
    ],
    opcionesAgrupar: [
      { id: 'categoryName', label: 'Categoría', getKey: (r) => String(r.categoryName ?? '') },
      { id: 'disponibleLabel', label: 'Disponibilidad', getKey: (r) => String(r.disponibleLabel ?? '') },
    ],
    opcionesGrafica: [
      { id: 'importe', label: 'Por importe vendido (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows.filter((r) => Number(r.importeVendido) > 0), (r) => String(r.name), (r) => Number(r.importeVendido || 0)) },
      { id: 'categoria', label: 'Por categoría (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.categoryName), (r) => Number(r.importeVendido || 0)) },
      { id: 'disponible', label: 'Por disponibilidad', usaColoresEstado: true, medida: 'cantidad', construir: (rows) => groupSlices(rows, (r) => String(r.disponibleLabel)) },
    ],
    calcularIndicadores: (rows) => {
      const units = rows.reduce((s, r) => s + Number(r.unidadesVendidas || 0), 0);
      const monto = rows.reduce((s, r) => s + Number(r.importeVendido || 0), 0);
      const sinMov = rows.filter((r) => !r.conVentas).length;
      return [
        { id: 'count', label: 'Productos', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'units', label: 'Unidades vendidas', valorNumerico: units, valorFormateado: formatearNumero(units) },
        { id: 'monto', label: 'Importe vendido', valorNumerico: monto, valorFormateado: formatearMonedaMXN(monto) },
        { id: 'sinMov', label: 'Sin movimiento', valorNumerico: sinMov, valorFormateado: formatearNumero(sinMov) },
      ];
    },
  },

  categorias: {
    id: 'categorias',
    label: 'Categorías',
    fileSlug: 'Categorias',
    tieneFecha: true,
    esAgregadoPorPeriodo: true,
    permiteComparar: true,
    camposBusqueda: [{ value: 'name', label: 'Categoría' }],
    placeholderBuscador: 'Buscar categoría…',
    desplegablePrincipal: {
      label: 'Estado',
      multiple: false,
      opciones: [
        { value: 'si', label: 'Activa' },
        { value: 'no', label: 'Inactiva' },
      ],
      match: (r, vals) => matchBool(r.isActive, vals[0]),
    },
    grupos: [],
    filtrosAvanzados: [],
    columnas: [
      { id: 'name', header: 'Categoría', sortType: 'text', getRaw: (r) => String(r.name ?? '') },
      { id: 'estadoLabel', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.estadoLabel ?? '') },
      { id: 'productCountNum', header: 'Productos', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.productCountNum ?? 0), format: (r) => formatearNumero(Number(r.productCountNum ?? 0)) },
      { id: 'unidadesVendidas', header: 'Unidades vendidas', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.unidadesVendidas ?? 0), format: (r) => formatearNumero(Number(r.unidadesVendidas ?? 0)) },
      { id: 'importeVendido', header: 'Importe vendido', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.importeVendido ?? 0), format: (r) => formatearMonedaMXN(Number(r.importeVendido ?? 0)) },
    ],
    opcionesAgrupar: [],
    opcionesGrafica: [
      { id: 'importe', label: 'Participación por importe (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows.filter((r) => Number(r.importeVendido) > 0), (r) => String(r.name), (r) => Number(r.importeVendido || 0)) },
    ],
    calcularIndicadores: (rows) => {
      const units = rows.reduce((s, r) => s + Number(r.unidadesVendidas || 0), 0);
      const monto = rows.reduce((s, r) => s + Number(r.importeVendido || 0), 0);
      return [
        { id: 'count', label: 'Categorías', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'units', label: 'Unidades vendidas', valorNumerico: units, valorFormateado: formatearNumero(units) },
        { id: 'monto', label: 'Importe total', valorNumerico: monto, valorFormateado: formatearMonedaMXN(monto) },
      ];
    },
  },

  pedidos: {
    id: 'pedidos',
    label: 'Pedidos',
    fileSlug: 'Pedidos',
    tieneFecha: true,
    permiteColumnas: true,
    permiteComparar: true,
    campoFecha: 'createdAt',
    camposBusqueda: [
      { value: 'todos', label: 'Todos los campos' },
      { value: 'folio', label: 'Folio' },
      { value: 'customerName', label: 'Cliente' },
      { value: 'staffName', label: 'Atendido por' },
    ],
    placeholderBuscador: 'Buscar por folio, cliente o empleado…',
    desplegablePrincipal: {
      label: 'Estado del pedido',
      multiple: true,
      opciones: [
        { value: 'LISTO', label: 'Listo' },
        { value: 'EN_PREPARACION', label: 'En preparación' },
        { value: 'PENDIENTE_PAGO', label: 'Pendiente de pago' },
        { value: 'EXPIRADA', label: 'Expirada' },
      ],
      match: (r, vals) => matchMulti(r.status, vals),
    },
    grupos: ['Canal y Pago', 'Importes y Horario'],
    filtrosAvanzados: [
      { id: 'source', label: 'Canal', grupo: 'Canal y Pago', tipo: 'select', opciones: [{ value: 'CASHIER', label: 'Caja (POS)' }, { value: 'MOBILE', label: 'App Móvil' }], match: (r, v) => matchSelect(r.source, v) },
      { id: 'paymentMethod', label: 'Método de pago', grupo: 'Canal y Pago', tipo: 'select', opciones: [{ value: 'CASH', label: 'Efectivo' }, { value: 'STRIPE', label: 'Tarjeta' }], match: (r, v) => matchSelect(r.paymentMethod, v) },
      { id: 'importePesos', label: 'Importe', grupo: 'Importes y Horario', tipo: 'number_range', isCurrency: true, match: (r, v) => matchNumeroRango(r.importePesos, v) },
      { id: 'hora', label: 'Horario', grupo: 'Importes y Horario', tipo: 'hour_range', match: (r, v) => matchHoraRango(r.hora, v) },
    ],
    columnas: [
      { id: 'folio', header: 'Folio', sortType: 'text', getRaw: (r) => String(r.folio ?? '') },
      { id: 'createdAt', header: 'Creación', sortType: 'date', getRaw: (r) => String(r.createdAt ?? ''), format: (r) => formatearFechaHora(String(r.createdAt ?? '')) },
      { id: 'status', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.status ?? '') },
      { id: 'sourceLabel', header: 'Canal', sortType: 'text', getRaw: (r) => String(r.sourceLabel ?? '') },
      { id: 'methodLabel', header: 'Pago', sortType: 'text', getRaw: (r) => String(r.methodLabel ?? '') },
      { id: 'customerName', header: 'Cliente', sortType: 'text', getRaw: (r) => String(r.customerName ?? '') },
      { id: 'staffName', header: 'Atendido por', sortType: 'text', getRaw: (r) => String(r.staffName ?? '') },
      { id: 'prepMin', header: 'Prep. (min)', align: 'right', sortType: 'number', getRaw: (r) => (r.prepMin !== null && r.prepMin !== undefined ? Number(r.prepMin) : null), format: (r) => (r.prepMin !== null && r.prepMin !== undefined ? `${r.prepMin} min` : '—') },
      { id: 'importePesos', header: 'Importe', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.importePesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.importePesos ?? 0)) },
    ],
    opcionesAgrupar: [
      { id: 'status', label: 'Estado', getKey: (r) => String(r.status ?? '') },
      { id: 'sourceLabel', label: 'Canal', getKey: (r) => String(r.sourceLabel ?? '') },
      { id: 'methodLabel', label: 'Método de pago', getKey: (r) => String(r.methodLabel ?? '') },
    ],
    opcionesGrafica: [
      { id: 'status', label: 'Por estado del pedido', usaColoresEstado: true, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => r.status === 'LISTO' ? 'Listo' : r.status === 'EN_PREPARACION' ? 'En preparación' : r.status === 'PENDIENTE_PAGO' ? 'Pendiente de pago' : 'Expirada', (r) => Number(r.importePesos || 0)) },
      { id: 'source', label: 'Por canal (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.sourceLabel), (r) => Number(r.importePesos || 0)) },
    ],
    calcularIndicadores: (rows) => {
      const total = rows.reduce((s, r) => s + Number(r.importePesos || 0), 0);
      const listos = rows.filter((r) => r.status === 'LISTO').length;
      const exp = rows.filter((r) => r.status === 'EXPIRADA').length;
      return [
        { id: 'total', label: 'Pedidos', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'listos', label: 'Listos', valorNumerico: listos, valorFormateado: formatearNumero(listos) },
        { id: 'expirados', label: 'Expirados', valorNumerico: exp, valorFormateado: formatearNumero(exp) },
        { id: 'monto', label: 'Importe total', valorNumerico: total, valorFormateado: formatearMonedaMXN(total) },
      ];
    },
  },

  clientes: {
    id: 'clientes',
    label: 'Clientes',
    fileSlug: 'Clientes',
    tieneFecha: true,
    esAgregadoPorPeriodo: true,
    permiteTopN: true,
    camposBusqueda: [
      { value: 'todos', label: 'Todos los campos' },
      { value: 'name', label: 'Nombre' },
      { value: 'customerNumberLabel', label: 'No. Cliente' },
      { value: 'phoneLabel', label: 'Teléfono' },
    ],
    placeholderBuscador: 'Buscar por nombre, número de cliente o teléfono…',
    desplegablePrincipal: {
      label: 'Compras en periodo',
      multiple: false,
      opciones: [
        { value: 'si', label: 'Con compras' },
        { value: 'no', label: 'Sin compras' },
      ],
      match: (r, vals) => matchBool(r.conCompras, vals[0]),
    },
    grupos: ['Actividad y Estado', 'Consumo'],
    filtrosAvanzados: [
      { id: 'isActive', label: 'Cuenta activa', grupo: 'Actividad y Estado', tipo: 'boolean', match: (r, v) => matchBool(r.isActive, v) },
      { id: 'recurrente', label: 'Cliente recurrente (>1 orden)', grupo: 'Actividad y Estado', tipo: 'boolean', match: (r, v) => matchBool(r.recurrente, v) },
      { id: 'gastoPeriodo', label: 'Consumo en periodo', grupo: 'Consumo', tipo: 'number_range', isCurrency: true, match: (r, v) => matchNumeroRango(r.gastoPeriodo, v) },
    ],
    columnas: [
      { id: 'name', header: 'Cliente', sortType: 'text', getRaw: (r) => String(r.name ?? '') },
      { id: 'customerNumberLabel', header: 'No. Cliente', sortType: 'text', getRaw: (r) => String(r.customerNumberLabel ?? '') },
      { id: 'phoneLabel', header: 'Teléfono', sortType: 'text', getRaw: (r) => String(r.phoneLabel ?? '') },
      { id: 'estadoLabel', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.estadoLabel ?? '') },
      { id: 'ordenesPeriodo', header: 'Órdenes', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.ordenesPeriodo ?? 0), format: (r) => formatearNumero(Number(r.ordenesPeriodo ?? 0)) },
      { id: 'unidadesPeriodo', header: 'Unidades', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.unidadesPeriodo ?? 0), format: (r) => formatearNumero(Number(r.unidadesPeriodo ?? 0)) },
      { id: 'gastoPeriodo', header: 'Consumo (MXN)', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.gastoPeriodo ?? 0), format: (r) => formatearMonedaMXN(Number(r.gastoPeriodo ?? 0)) },
      { id: 'ultimaCompra', header: 'Última compra', sortType: 'date', getRaw: (r) => (r.ultimaCompra ? String(r.ultimaCompra) : ''), format: (r) => (r.ultimaCompra ? formatearFechaHora(String(r.ultimaCompra)) : '—') },
    ],
    opcionesAgrupar: [],
    opcionesGrafica: [
      { id: 'consumo', label: 'Top clientes por consumo (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows.filter((r) => Number(r.gastoPeriodo) > 0), (r) => String(r.name), (r) => Number(r.gastoPeriodo || 0)) },
      { id: 'actividad', label: 'Con compras vs Sin compras', usaColoresEstado: false, medida: 'cantidad', construir: (rows) => groupSlices(rows, (r) => (r.conCompras ? 'Con compras' : 'Sin compras')) },
    ],
    calcularIndicadores: (rows) => {
      const activos = rows.filter((r) => r.conCompras).length;
      const recurrentes = rows.filter((r) => r.recurrente).length;
      const total = rows.reduce((s, r) => s + Number(r.gastoPeriodo || 0), 0);
      return [
        { id: 'total', label: 'Clientes', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'activos', label: 'Con compras', valorNumerico: activos, valorFormateado: formatearNumero(activos) },
        { id: 'recurrentes', label: 'Recurrentes', valorNumerico: recurrentes, valorFormateado: formatearNumero(recurrentes) },
        { id: 'consumo', label: 'Consumo total', valorNumerico: total, valorFormateado: formatearMonedaMXN(total) },
      ];
    },
  },

  caja: {
    id: 'caja',
    label: 'Cortes de Caja',
    fileSlug: 'Cortes_Caja',
    tieneFecha: true,
    campoFecha: 'openedAt',
    camposBusqueda: [
      { value: 'todos', label: 'Todos los campos' },
      { value: 'id', label: 'No. Sesión' },
      { value: 'employeeName', label: 'Cajero' },
      { value: 'closedByName', label: 'Cerrada por' },
    ],
    placeholderBuscador: 'Buscar por sesión, cajero o quien cerró…',
    desplegablePrincipal: {
      label: 'Estado de diferencia',
      multiple: true,
      opciones: [
        { value: 'cuadrada', label: 'Sin diferencia' },
        { value: 'faltante', label: 'Con faltante' },
        { value: 'sobrante', label: 'Con sobrante' },
        { value: 'abierta', label: 'Abierta' },
      ],
      match: (r, vals) => matchMulti(r.diffEstado, vals),
    },
    grupos: ['Montos del corte'],
    filtrosAvanzados: [
      { id: 'fondoPesos', label: 'Fondo inicial', grupo: 'Montos del corte', tipo: 'number_range', isCurrency: true, match: (r, v) => matchNumeroRango(r.fondoPesos, v) },
      { id: 'diferenciaPesos', label: 'Diferencia', grupo: 'Montos del corte', tipo: 'number_range', isCurrency: true, match: (r, v) => matchNumeroRango(r.diferenciaPesos, v) },
    ],
    columnas: [
      { id: 'id', header: 'Sesión', sortType: 'text', getRaw: (r) => `#${r.id}` },
      { id: 'employeeName', header: 'Cajero', sortType: 'text', getRaw: (r) => String(r.employeeName ?? '') },
      { id: 'estadoCaja', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.estadoCaja ?? '') },
      { id: 'openedAt', header: 'Apertura', sortType: 'date', getRaw: (r) => String(r.openedAt ?? ''), format: (r) => formatearFechaHora(String(r.openedAt ?? '')) },
      { id: 'fondoPesos', header: 'Fondo inicial', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.fondoPesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.fondoPesos ?? 0)) },
      { id: 'esperadoPesos', header: 'Esperado', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => (r.esperadoPesos !== null && r.esperadoPesos !== undefined ? Number(r.esperadoPesos) : null), format: (r) => (r.esperadoPesos !== null && r.esperadoPesos !== undefined ? formatearMonedaMXN(Number(r.esperadoPesos)) : '—') },
      { id: 'contadoPesos', header: 'Contado', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => (r.contadoPesos !== null && r.contadoPesos !== undefined ? Number(r.contadoPesos) : null), format: (r) => (r.contadoPesos !== null && r.contadoPesos !== undefined ? formatearMonedaMXN(Number(r.contadoPesos)) : '—') },
      { id: 'diferenciaPesos', header: 'Diferencia', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => (r.diferenciaPesos !== null && r.diferenciaPesos !== undefined ? Number(r.diferenciaPesos) : null), format: (r) => (r.diferenciaPesos !== null && r.diferenciaPesos !== undefined ? formatearMonedaMXN(Number(r.diferenciaPesos)) : '—') },
    ],
    opcionesAgrupar: [
      { id: 'employeeName', label: 'Cajero', getKey: (r) => String(r.employeeName ?? '') },
      { id: 'estadoCaja', label: 'Estado', getKey: (r) => String(r.estadoCaja ?? '') },
    ],
    opcionesGrafica: [
      { id: 'diff', label: 'Por resultado del corte', usaColoresEstado: true, medida: 'cantidad', construir: (rows) => groupSlices(rows, (r) => r.diffEstado === 'cuadrada' ? 'Cuadrada' : r.diffEstado === 'faltante' ? 'Faltante' : r.diffEstado === 'sobrante' ? 'Sobrante' : 'Abierta') },
      { id: 'cajero', label: 'Por cajero (Efectivo contado)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows, (r) => String(r.employeeName), (r) => Number(r.contadoPesos || 0)) },
    ],
    calcularIndicadores: (rows) => {
      const cerradas = rows.filter((r) => r.cerrada).length;
      const contado = rows.reduce((s, r) => s + Number(r.contadoPesos || 0), 0);
      const diff = rows.reduce((s, r) => s + Number(r.diferenciaPesos || 0), 0);
      return [
        { id: 'sesiones', label: 'Sesiones', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'cerradas', label: 'Cerradas', valorNumerico: cerradas, valorFormateado: formatearNumero(cerradas) },
        { id: 'contado', label: 'Efectivo contado', valorNumerico: contado, valorFormateado: formatearMonedaMXN(contado) },
        { id: 'diff', label: 'Diferencia neta', valorNumerico: diff, valorFormateado: formatearMonedaMXN(diff) },
      ];
    },
  },

  personal: {
    id: 'personal',
    label: 'Personal / Cajeros',
    fileSlug: 'Personal',
    tieneFecha: true,
    esAgregadoPorPeriodo: true,
    camposBusqueda: [
      { value: 'todos', label: 'Todos' },
      { value: 'name', label: 'Nombre' },
      { value: 'usernameLabel', label: 'Usuario' },
    ],
    placeholderBuscador: 'Buscar por nombre o usuario…',
    desplegablePrincipal: {
      label: 'Rol',
      multiple: true,
      opciones: [
        { value: 'ADMINISTRADOR', label: 'Administrador' },
        { value: 'CAJERO', label: 'Cajero' },
        { value: 'PREPARACION', label: 'Preparación' },
      ],
      match: (r, vals) => matchMulti(r.role, vals),
    },
    grupos: ['Estado y Actividad'],
    filtrosAvanzados: [
      { id: 'isActive', label: 'Cuenta activa', grupo: 'Estado y Actividad', tipo: 'boolean', match: (r, v) => matchBool(r.isActive, v) },
      { id: 'conCobros', label: 'Con cobros en periodo', grupo: 'Estado y Actividad', tipo: 'boolean', match: (r, v) => matchBool(r.conCobros, v) },
    ],
    columnas: [
      { id: 'name', header: 'Nombre', sortType: 'text', getRaw: (r) => String(r.name ?? '') },
      { id: 'usernameLabel', header: 'Usuario', sortType: 'text', getRaw: (r) => String(r.usernameLabel ?? '') },
      { id: 'role', header: 'Rol', sortType: 'text', getRaw: (r) => String(r.role ?? '') },
      { id: 'estadoLabel', header: 'Estado', sortType: 'text', getRaw: (r) => String(r.estadoLabel ?? '') },
      { id: 'ticketsCobrados', header: 'Tickets', align: 'right', sortType: 'number', totalTipo: 'sum_number', getRaw: (r) => Number(r.ticketsCobrados ?? 0), format: (r) => formatearNumero(Number(r.ticketsCobrados ?? 0)) },
      { id: 'efectivoPesos', header: 'Efectivo', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.efectivoPesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.efectivoPesos ?? 0)) },
      { id: 'tarjetaPesos', header: 'Tarjeta', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.tarjetaPesos ?? 0), format: (r) => formatearMonedaMXN(Number(r.tarjetaPesos ?? 0)) },
      { id: 'totalCobrado', header: 'Total cobrado', align: 'right', sortType: 'number', totalTipo: 'sum_currency', isCurrency: true, getRaw: (r) => Number(r.totalCobrado ?? 0), format: (r) => formatearMonedaMXN(Number(r.totalCobrado ?? 0)) },
    ],
    opcionesAgrupar: [],
    opcionesGrafica: [
      { id: 'cobrado', label: 'Por total cobrado (MXN)', usaColoresEstado: false, medida: 'cantidad_y_monto', construir: (rows) => groupSlices(rows.filter((r) => Number(r.totalCobrado) > 0), (r) => String(r.name), (r) => Number(r.totalCobrado || 0)) },
    ],
    calcularIndicadores: (rows) => {
      const tickets = rows.reduce((s, r) => s + Number(r.ticketsCobrados || 0), 0);
      const total = rows.reduce((s, r) => s + Number(r.totalCobrado || 0), 0);
      return [
        { id: 'staff', label: 'Personal', valorNumerico: rows.length, valorFormateado: formatearNumero(rows.length) },
        { id: 'tickets', label: 'Tickets cobrados', valorNumerico: tickets, valorFormateado: formatearNumero(tickets) },
        { id: 'total', label: 'Total cobrado', valorNumerico: total, valorFormateado: formatearMonedaMXN(total) },
      ];
    },
  },
};
