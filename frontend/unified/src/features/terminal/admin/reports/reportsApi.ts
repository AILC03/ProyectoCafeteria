import { ApiError, apiFetch, apiFetchFile } from '../../../../shared/api/client';
import { resolveDownloadFilename, saveCsvToBrowser } from '../downloads/csvDownload';

export type ReportMethod = 'CASH' | 'STRIPE';
export type ReportSource = 'MOBILE' | 'CASHIER';
export type ReportGranularity = 'hour' | 'day';
export type ReportSection =
  | 'resumen'
  | 'serie'
  | 'ventas'
  | 'productos'
  | 'categorias'
  | 'caja';

export const ALL_REPORT_SECTIONS: ReadonlyArray<{ id: ReportSection; label: string }> = [
  { id: 'resumen', label: 'Resumen y KPIs' },
  { id: 'serie', label: 'Serie de ventas' },
  { id: 'ventas', label: 'Detalle de ventas' },
  { id: 'productos', label: 'Productos' },
  { id: 'categorias', label: 'Categorías' },
  { id: 'caja', label: 'Cajeros y caja' },
];

export type ReportFilterOptions = {
  categories: { id: string; name: string; isActive: boolean }[];
  products: { id: string; name: string; categoryId: string; isAvailable: boolean }[];
  cashiers: { id: string; name: string; role: string }[];
};

export type ExecutiveReportParams = {
  from: string;
  to: string;
  method?: ReportMethod;
  source?: ReportSource;
  categoryId?: string;
  productId?: string;
  cashierId?: string;
  granularity?: ReportGranularity;
  compare?: boolean;
};

export type ReportComparisonMetric = {
  previous: string;
  change: string;
  changePercent: string | null;
};

export type ExecutiveReportOverview = {
  generatedAt: string;
  currency: 'MXN';
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    timeZone: 'America/Tijuana';
  };
  filters: {
    method: ReportMethod | null;
    source: ReportSource | null;
    categoryId: string | null;
    categoryName: string | null;
    productId: string | null;
    productName: string | null;
    cashierId: string | null;
    cashierName: string | null;
    granularity: ReportGranularity;
    compare: boolean;
  };
  kpis: {
    grossSalesCents: string;
    refundsCents: string;
    netSalesCents: string;
    ticketCount: string;
    averageTicketCents: string;
    unitsSold: string;
    avgPrepSeconds: number | null;
    expiredOrdersCount: string;
    totalOrdersCount: string;
    abandonedRatePercent: string;
    comparison: {
      grossSalesCents: ReportComparisonMetric;
      netSalesCents: ReportComparisonMetric;
      ticketCount: ReportComparisonMetric;
      averageTicketCents: ReportComparisonMetric;
      unitsSold: ReportComparisonMetric;
    };
  };
  paymentMix: {
    cashCents: string;
    cashCount: string;
    cashSharePercent: string;
    stripeCents: string;
    stripeCount: string;
    stripeSharePercent: string;
  };
  sourceMix: {
    mobileCents: string;
    mobileCount: string;
    mobileSharePercent: string;
    cashierCents: string;
    cashierCount: string;
    cashierSharePercent: string;
  };
  series: {
    granularity: ReportGranularity;
    buckets: {
      start: string;
      end: string;
      localStart: string;
      partial: boolean;
      totalCents: string;
      ticketCount: string;
      unitsSold: string;
      previousTotalCents: string | null;
      previousTicketCount: string | null;
      previousUnitsSold: string | null;
    }[];
  };
  hourlyDistribution: {
    hour: number;
    label: string;
    totalCents: string;
    ticketCount: string;
    unitsSold: string;
  }[];
  weekdayDistribution: {
    weekday: number;
    label: string;
    totalCents: string;
    ticketCount: string;
  }[];
  topProducts: {
    productId: string;
    name: string;
    categoryName: string;
    unitsSold: string;
    totalCents: string;
    sharePercent: string;
  }[];
  noMovementProducts: {
    productId: string;
    name: string;
    categoryName: string;
    isAvailable: boolean;
    basePriceCents: string;
  }[];
  categoryParticipation: {
    categoryId: string;
    name: string;
    isActive: boolean;
    unitsSold: string;
    totalCents: string;
    ticketCount: string;
    sharePercent: string;
  }[];
  cashierPerformance: {
    cashierId: string;
    cashierName: string;
    ticketCount: string;
    totalCents: string;
    cashCents: string;
    stripeCents: string;
    averageTicketCents: string;
    sharePercent: string;
  }[];
  cashSessions: {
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
  }[];
  recentSales: {
    saleId: string;
    saleNumber: string;
    orderId: string;
    folio: string;
    soldAtUtc: string;
    soldAtLocal: string;
    method: ReportMethod;
    source: ReportSource;
    orderStatus: string;
    cashierName: string;
    customerName: string;
    totalCents: string;
    unitsSold: string;
    ticketItems: string;
  }[];
};

function buildReportSearchParams(
  params: ExecutiveReportParams,
  extra?: { sections?: ReportSection[]; title?: string },
): string {
  const sp = new URLSearchParams();
  sp.set('from', params.from);
  sp.set('to', params.to);
  if (params.method) sp.set('method', params.method);
  if (params.source) sp.set('source', params.source);
  if (params.categoryId) sp.set('categoryId', params.categoryId);
  if (params.productId) sp.set('productId', params.productId);
  if (params.cashierId) sp.set('cashierId', params.cashierId);
  if (params.granularity) sp.set('granularity', params.granularity);
  if (params.compare !== undefined) sp.set('compare', params.compare ? 'true' : 'false');
  if (extra?.sections && extra.sections.length > 0) {
    sp.set('sections', extra.sections.join(','));
  }
  if (extra?.title && extra.title.trim().length > 0) {
    sp.set('title', extra.title.trim());
  }
  return `?${sp.toString()}`;
}

export async function getReportFilterOptions(signal?: AbortSignal): Promise<ReportFilterOptions> {
  const response = await apiFetch<{ data: ReportFilterOptions }>('/admin/reports/filters', {
    signal,
  });
  return response.data;
}

export async function getExecutiveReportOverview(
  params: ExecutiveReportParams,
  signal?: AbortSignal,
): Promise<ExecutiveReportOverview> {
  const query = buildReportSearchParams(params);
  const response = await apiFetch<{ data: ExecutiveReportOverview }>(
    `/admin/reports/overview${query}`,
    { signal },
  );
  return response.data;
}

export async function downloadExecutiveReport(
  format: 'pdf' | 'xlsx',
  params: ExecutiveReportParams,
  options: { sections?: ReportSection[]; title?: string; signal?: AbortSignal } = {},
): Promise<{ filename: string }> {
  const query = buildReportSearchParams(params, {
    sections: options.sections,
    title: options.title,
  });
  const endpoint = format === 'pdf' ? '/admin/reports/export.pdf' : '/admin/reports/export.xlsx';
  const accept =
    format === 'pdf'
      ? 'application/pdf, application/problem+json'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/problem+json';
  const expectedContentType =
    format === 'pdf'
      ? /^application\/pdf(?:;|$)/i
      : /^application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet(?:;|$)/i;

  const { blob, contentDisposition } = await apiFetchFile(`${endpoint}${query}`, {
    signal: options.signal,
    headers: { Accept: accept },
    expectedContentType,
  });
  const fallback = `reporte-ejecutivo.${format}`;
  const filename = resolveDownloadFilename(contentDisposition, fallback, format);
  saveCsvToBrowser(blob, filename);
  return { filename };
}

export type CustomersReportParams = {
  from: string;
  to: string;
  customerType?: 'registered' | 'guest';
  source?: ReportSource;
  method?: ReportMethod;
  search?: string;
};

export type CustomersReportData = {
  period: { from: string; to: string };
  generatedAt: string;
  filters: {
    customerType: string | null;
    source: string | null;
    method: string | null;
    search: string | null;
  };
  summary: {
    totalRegisteredCustomers: string;
    newCustomersInPeriod: string;
    activeCustomersInPeriod: string;
    repeatCustomersInPeriod: string;
    registeredOrdersCount: string;
    registeredTotalCents: string;
    guestOrdersCount: string;
    guestTotalCents: string;
    averageCustomerSpendCents: string;
    repeatRatePercent: string;
  };
  ranking: Array<{
    customerId: string | null;
    customerNumber: string | null;
    customerName: string;
    customerType: 'registered' | 'guest';
    ordersCount: string;
    unitsSold: string;
    totalCents: string;
    lastOrderAt: string;
    preferredMethod: string;
  }>;
  dailyActivity: Array<{
    day: string;
    newRegistrations: string;
    activeCustomers: string;
    totalCents: string;
  }>;
};

export type OrdersReportParams = {
  from: string;
  to: string;
  status?: 'PENDIENTE_PAGO' | 'EN_PREPARACION' | 'LISTO' | 'EXPIRADA';
  source?: ReportSource;
  method?: ReportMethod;
};

export type OrdersReportOverview = {
  period: { from: string; to: string };
  generatedAt: string;
  summary: {
    totalOrders: number;
    readyCount: number;
    prepCount: number;
    pendingCount: number;
    expiredCount: number;
    totalCents: string;
    avgPrepSeconds: number | null;
  };
  rows: Array<{
    orderId: string;
    folio: string;
    createdAtLocal: string;
    status: string;
    source: string;
    paymentMethod: string;
    customerName: string;
    totalCents: string;
    prepSeconds: string | null;
  }>;
};

export type CashReportParams = {
  from: string;
  to: string;
  status?: 'OPEN' | 'CLOSED';
  difference?: 'WITH_DIFFERENCE' | 'SHORTAGE' | 'SURPLUS' | 'NONE';
};

function toQuery(obj: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') sp.set(k, v);
  }
  return `?${sp.toString()}`;
}

export async function getCustomersReport(
  params: CustomersReportParams,
  signal?: AbortSignal,
): Promise<CustomersReportData> {
  const q = toQuery({
    from: params.from,
    to: params.to,
    customerType: params.customerType,
    source: params.source,
    method: params.method,
    search: params.search,
  });
  const res = await apiFetch<{ data: CustomersReportData }>(`/admin/reports/customers${q}`, { signal });
  return res.data;
}

export async function getOrdersReportOverview(
  params: OrdersReportParams,
  signal?: AbortSignal,
): Promise<OrdersReportOverview> {
  const q = toQuery({
    from: params.from,
    to: params.to,
    status: params.status,
    source: params.source,
    method: params.method,
  });
  const res = await apiFetch<{ data: OrdersReportOverview }>(`/admin/reports/orders${q}`, { signal });
  return res.data;
}

export async function downloadReportFile(
  endpoint: string,
  query: string,
  format: 'pdf' | 'xlsx',
  fallbackBase: string,
  signal?: AbortSignal,
): Promise<{ filename: string }> {
  const accept =
    format === 'pdf'
      ? 'application/pdf, application/problem+json'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/problem+json';
  const expectedContentType =
    format === 'pdf'
      ? /^application\/pdf(?:;|$)/i
      : /^application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet(?:;|$)/i;

  const { blob, contentDisposition } = await apiFetchFile(`${endpoint}${query}`, {
    signal,
    headers: { Accept: accept },
    expectedContentType,
  });
  const filename = resolveDownloadFilename(contentDisposition, `${fallbackBase}.${format}`, format);
  saveCsvToBrowser(blob, filename);
  return { filename };
}

export function buildCustomersReportQuery(params: CustomersReportParams): string {
  return toQuery({
    from: params.from,
    to: params.to,
    customerType: params.customerType,
    source: params.source,
    method: params.method,
    search: params.search,
  });
}

export function buildOrdersReportQuery(params: OrdersReportParams): string {
  return toQuery({
    from: params.from,
    to: params.to,
    status: params.status,
    source: params.source,
    method: params.method,
  });
}

export function buildCashReportQuery(params: CashReportParams): string {
  return toQuery({
    from: params.from,
    to: params.to,
    status: params.status,
    difference: params.difference,
  });
}

export function formatExecutiveReportError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'La consulta fue cancelada.';
  }
  if (error instanceof ApiError) {
    if (error.status === 400) return 'Alguno de los filtros o el rango de fechas no es válido.';
    if (error.status === 401) return 'Tu sesión venció. Vuelve a iniciar sesión.';
    if (error.status === 403) return 'Solo administración o gerencia puede acceder a los reportes.';
    if (error.status === 429) return 'Demasiadas consultas seguidas. Espera unos segundos.';
  }
  return 'No fue posible cargar el reporte. Intenta nuevamente.';
}
