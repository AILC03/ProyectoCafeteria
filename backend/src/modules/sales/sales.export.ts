import {
  serializeCsv,
  serializeCsvReport,
  type CsvMetadata,
  type CsvValue,
} from '../../shared/http/csv.js';
import {
  serializeXlsx,
  type XlsxCellValue,
  type XlsxChartSpec,
  type XlsxRow,
} from '../../shared/http/xlsx.js';
import { SALES_PDF_COLUMN_RATIOS, serializePdfReport } from '../../shared/http/pdf.js';
import {
  CATEGORY_EXPORT_MAX_ROWS,
  NO_MOVEMENT_EXPORT_MAX_ROWS,
  RANKING_EXPORT_MAX_ROWS,
  SALES_EXPORT_MAX_ROWS,
  type SalesExportRow,
} from './sales.read.repository.js';

const CURRENCY = 'MXN';
const TIME_ZONE = 'America/Tijuana';
const ROW_ORDER = 'soldAtUtc ASC, saleId ASC';

const EXPORT_TITLES: Record<string, string> = {
  'sales-export': 'Reporte de ventas',
  'sales-series-export': 'Reporte de serie de ventas',
  'product-ranking-export': 'Reporte de ranking de productos',
  'no-movement-products-export': 'Reporte de productos sin movimiento',
  'category-participation-export': 'Reporte de participación por categorías',
};

export type CsvExport = { filename: string; body: Buffer };
type Period = { from: Date; to: Date };
type Method = 'CASH' | 'STRIPE';

function methodMetadata(method?: Method): string {
  return method ?? 'all';
}

function filenameMethod(method?: Method): string {
  return (method ?? 'all').toLowerCase();
}

/** `YYYYMMDDTHHMMSSZ` sin fracciones, solo con dígitos y ASCII. */
function compactInstant(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function filename(parts: readonly string[]): string {
  return `${parts.join('-')}.csv`;
}

function commonMetadata(
  exportId: string,
  period: Period,
  method: Method | undefined,
  generatedAt: string,
): CsvMetadata {
  return [
    ['export', exportId],
    ['schemaVersion', '1'],
    ['title', EXPORT_TITLES[exportId] ?? exportId],
    ['generatedAt', generatedAt],
    ['generatedAtLocal', formatLocalDateTime(generatedAt)],
    ['currency', CURRENCY],
    ['timeZone', TIME_ZONE],
    ['period.from', period.from.toISOString()],
    ['period.to', period.to.toISOString()],
    [
      'periodLabel',
      `${formatLocalDateTime(period.from)} – ${formatLocalDateTime(period.to)} (${TIME_ZONE})`,
    ],
    ['method', methodMetadata(method)],
    ['methodLabel', methodLabelEs(method)],
  ];
}

function footerMetadata(rowCount: number, rowLimit: number, truncated = false): CsvMetadata {
  return [
    ['rowCount', String(rowCount)],
    ['rowLimit', String(rowLimit)],
    ['truncated', String(truncated)],
    ['contentKind', 'data'],
    ['containsImage', 'false'],
  ];
}

const text = (value: string): CsvValue => ({ text: value });

export type SalesExportData = {
  rows: SalesExportRow[];
  totals: { totalCents: bigint; unitsSold: bigint; lineCount: bigint };
};

export function buildSalesCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  data: SalesExportData,
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('sales-export', period, method, generatedAt),
    ['rowOrder', ROW_ORDER],
    ['orderStatusScope', 'current-at-generation'],
    ['orderStatusScopeLabel', 'Estado actual de la orden al generar'],
    ...footerMetadata(data.rows.length, SALES_EXPORT_MAX_ROWS),
    ['totals.totalCents', data.totals.totalCents.toString()],
    ['totals.totalCentsLabel', formatCentsReport(data.totals.totalCents.toString())],
    ['totals.unitsSold', data.totals.unitsSold.toString()],
    ['totals.lineCount', data.totals.lineCount.toString()],
  ];
  const rows = data.rows.map((row) => [
    row.saleId,
    text(row.saleNumber),
    row.orderId,
    row.paymentId,
    row.soldAtUtc,
    row.soldAtLocal,
    text(row.method),
    text(row.orderStatus),
    CURRENCY,
    row.totalCents,
    row.unitsSold,
    row.lineCount,
  ]);
  return {
    filename: filename([
      'dashboard',
      'sales',
      compactInstant(period.from),
      compactInstant(period.to),
      filenameMethod(method),
    ]),
    body: serializeCsv(
      metadata,
      [
        'saleId',
        'saleNumber',
        'orderId',
        'paymentId',
        'soldAtUtc',
        'soldAtLocal',
        'method',
        'orderStatus',
        'currency',
        'totalCents',
        'unitsSold',
        'lineCount',
      ],
      rows,
    ),
  };
}

export type SeriesExportItem = {
  start: string;
  end: string;
  localStart: string;
  effectiveFrom: string;
  effectiveTo: string;
  partial: boolean;
  totalCents: string;
  ticketCount: string;
  unitsSold: string;
};

export function buildSeriesCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  granularity: 'hour' | 'day',
  items: SeriesExportItem[],
): CsvExport {
  const totals = items.reduce(
    (accumulated, item) => ({
      totalCents: accumulated.totalCents + BigInt(item.totalCents),
      ticketCount: accumulated.ticketCount + BigInt(item.ticketCount),
      unitsSold: accumulated.unitsSold + BigInt(item.unitsSold),
    }),
    { totalCents: 0n, ticketCount: 0n, unitsSold: 0n },
  );
  const rowLimit = granularity === 'hour' ? 745 : 368;
  const metadata: CsvMetadata = [
    ...commonMetadata('sales-series-export', period, method, generatedAt),
    ['granularity', granularity],
    ['granularityLabel', granularity === 'hour' ? 'Por hora' : 'Por día'],
    ['bucketCount', String(items.length)],
    ['totals.totalCents', totals.totalCents.toString()],
    ['totals.totalCentsLabel', formatCentsReport(totals.totalCents.toString())],
    ['totals.ticketCount', totals.ticketCount.toString()],
    ['totals.unitsSold', totals.unitsSold.toString()],
    ...footerMetadata(items.length, rowLimit),
  ];
  const rows = items.map((item, index) => [
    String(index + 1),
    item.start,
    item.end,
    item.localStart,
    item.effectiveFrom,
    item.effectiveTo,
    String(item.partial),
    item.totalCents,
    item.ticketCount,
    item.unitsSold,
  ]);
  return {
    filename: filename([
      'dashboard',
      'sales-series',
      compactInstant(period.from),
      compactInstant(period.to),
      granularity,
      filenameMethod(method),
    ]),
    body: serializeCsv(
      metadata,
      [
        'bucketIndex',
        'startUtc',
        'endUtc',
        'localStart',
        'effectiveFromUtc',
        'effectiveToUtc',
        'partial',
        'totalCents',
        'ticketCount',
        'unitsSold',
      ],
      rows,
    ),
  };
}

const LOCAL_DT_FORMAT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatLocalDateTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return LOCAL_DT_FORMAT.format(d);
}

function methodLabelEs(method?: Method): string {
  if (method === 'CASH') return 'Efectivo';
  if (method === 'STRIPE') return 'Tarjeta (Stripe)';
  return 'Todos';
}

function nameSourceLabel(source: string): string {
  return source === 'snapshot' ? 'Histórico' : 'Actual';
}

function booleanLabel(value: boolean): string {
  return value ? 'Sí' : 'No';
}

/** Formato de reporte: pesos MXN con dos decimales y separador de miles. */
function formatCentsReport(cents: string): string {
  const value = BigInt(cents);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}$${whole}.${fraction}`;
}

const sCell = (value: string, style?: XlsxCellValue['style']): XlsxCellValue =>
  style === undefined ? { type: 'string', value } : { type: 'string', value, style };

const nCell = (value: number, style?: XlsxCellValue['style']): XlsxCellValue =>
  style === undefined ? { type: 'number', value } : { type: 'number', value, style };

function seriesItemToXlsxRow(item: SeriesExportItem, bucketIndex: number): XlsxRow {
  return [
    nCell(bucketIndex, 5),
    sCell(formatLocalDateTime(item.start)),
    sCell(formatLocalDateTime(item.end)),
    nCell(Number(item.totalCents) / 100, 4),
    nCell(Number(item.ticketCount), 5),
    nCell(Number(item.unitsSold), 5),
    sCell(item.partial ? 'Sí' : 'No'),
  ];
}

export function buildSeriesXlsx(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  granularity: 'hour' | 'day',
  items: SeriesExportItem[],
): CsvExport {
  let totalCents = 0n;
  let ticketCount = 0n;
  let unitsSold = 0n;
  const indexed = items.map((item, idx) => {
    totalCents += BigInt(item.totalCents);
    ticketCount += BigInt(item.ticketCount);
    unitsSold += BigInt(item.unitsSold);
    return { item, index: idx + 1 };
  });

  const activeItems = indexed.filter(
    ({ item }) => BigInt(item.totalCents) > 0n || BigInt(item.ticketCount) > 0n,
  );
  const summarySource =
    granularity === 'day' && indexed.length <= 35
      ? indexed
      : activeItems.length > 0
        ? activeItems
        : indexed.slice(0, 12);

  const summarySheetName = 'Resumen y Gráficas';
  const summaryHeaderRow: XlsxRow = [
    sCell('#', 3),
    sCell('Inicio (hora local)', 3),
    sCell('Fin (hora local)', 3),
    sCell('Importe (MXN)', 3),
    sCell('Tickets', 3),
    sCell('Unidades', 3),
    sCell('Parcial', 3),
  ];

  const summaryRows: XlsxRow[] = [
    [sCell('Reporte de Serie de Ventas', 1)],
    [
      sCell('Periodo:', 2),
      sCell(
        `${formatLocalDateTime(period.from)} al ${formatLocalDateTime(period.to)} (${TIME_ZONE})`,
      ),
    ],
    [sCell('Método de pago:', 2), sCell(methodLabelEs(method))],
    [sCell('Granularidad:', 2), sCell(granularity === 'hour' ? 'Por hora' : 'Por día')],
    [sCell('Generado:', 2), sCell(formatLocalDateTime(generatedAt))],
    [],
    [sCell('Resumen del periodo', 2)],
    [
      sCell('Importe total (MXN)', 3),
      sCell('Tickets totales', 3),
      sCell('Unidades vendidas', 3),
      sCell('Periodos con ventas', 3),
    ],
    [
      nCell(Number(totalCents) / 100, 7),
      nCell(Number(ticketCount), 5),
      nCell(Number(unitsSold), 5),
      sCell(`${activeItems.length} de ${items.length}`, 6),
    ],
    [],
    [
      sCell(
        summarySource === activeItems && activeItems.length < items.length
          ? 'Periodos con actividad (ver hoja "Detalle completo" para todas las horas)'
          : 'Detalle de la serie',
        2,
      ),
    ],
    summaryHeaderRow,
    ...summarySource.map(({ item, index }) => seriesItemToXlsxRow(item, index)),
  ];

  const firstDataRow = 13;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + summarySource.length - 1);
  const quotedSheet = `'${summarySheetName}'`;
  const charts: XlsxChartSpec[] = [
    {
      title: 'Importe de ventas (MXN)',
      kind: 'bar',
      fromCol: 8,
      fromRow: 1,
      toCol: 16,
      toRow: 16,
      valueAxisTitle: 'MXN ($)',
      series: [
        {
          name: 'Importe (MXN)',
          categoriesFormula: `${quotedSheet}!$B$${firstDataRow}:$B$${lastDataRow}`,
          valuesFormula: `${quotedSheet}!$D$${firstDataRow}:$D$${lastDataRow}`,
          colorHex: '1F4E78',
        },
      ],
    },
    {
      title: 'Tickets y Unidades vendidas',
      kind: 'line',
      fromCol: 8,
      fromRow: 17,
      toCol: 16,
      toRow: 32,
      valueAxisTitle: 'Cantidad',
      series: [
        {
          name: 'Tickets',
          categoriesFormula: `${quotedSheet}!$B$${firstDataRow}:$B$${lastDataRow}`,
          valuesFormula: `${quotedSheet}!$E$${firstDataRow}:$E$${lastDataRow}`,
          colorHex: '2E75B6',
        },
        {
          name: 'Unidades',
          categoriesFormula: `${quotedSheet}!$B$${firstDataRow}:$B$${lastDataRow}`,
          valuesFormula: `${quotedSheet}!$F$${firstDataRow}:$F$${lastDataRow}`,
          colorHex: '70AD47',
        },
      ],
    },
  ];

  const detailRows: XlsxRow[] = [
    [sCell(`Detalle completo (${granularity === 'hour' ? 'Por hora' : 'Por día'})`, 1)],
    [],
    summaryHeaderRow,
    ...indexed.map(({ item, index }) => seriesItemToXlsxRow(item, index)),
  ];

  const body = serializeXlsx([
    {
      name: summarySheetName,
      colWidths: [10, 22, 22, 16, 12, 12, 10],
      rows: summaryRows,
      charts,
    },
    {
      name: 'Detalle completo',
      colWidths: [10, 22, 22, 16, 12, 12, 10],
      rows: detailRows,
    },
  ]);

  return {
    filename: `dashboard-sales-series-${compactInstant(period.from)}-${compactInstant(period.to)}-${granularity}-${filenameMethod(method)}.xlsx`,
    body,
  };
}

export type RankingExportItem = {
  productId: string;
  name: string;
  nameSource: 'current' | 'snapshot';
  unitsSold: string;
  totalCents: string;
};

export function buildRankingCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  input: {
    metric: 'units' | 'amount';
    direction: 'top' | 'bottom';
    top: string;
    matchedProductCount: string;
    matchedUnitsSold: string;
    matchedTotalCents: string;
    items: RankingExportItem[];
  },
): CsvExport {
  const truncated = BigInt(input.matchedProductCount) > BigInt(input.items.length);
  const metadata: CsvMetadata = [
    ...commonMetadata('product-ranking-export', period, method, generatedAt),
    ['metric', input.metric],
    ['metricLabel', input.metric === 'units' ? 'Unidades' : 'Importe'],
    ['direction', input.direction],
    ['directionLabel', input.direction === 'top' ? 'Más vendidos' : 'Menos vendidos'],
    ['top', input.top],
    ['topLabel', `Top ${input.top}`],
    ['matchedProductCount', input.matchedProductCount],
    ['matchedTotals.unitsSold', input.matchedUnitsSold],
    ['matchedTotals.totalCents', input.matchedTotalCents],
    ['matchedTotals.totalCentsLabel', formatCentsReport(input.matchedTotalCents)],
    ...footerMetadata(input.items.length, RANKING_EXPORT_MAX_ROWS, truncated),
  ];
  const rows = input.items.map((item, index) => [
    String(index + 1),
    item.productId,
    text(item.name),
    text(item.nameSource),
    item.unitsSold,
    item.totalCents,
  ]);
  return {
    filename: filename([
      'dashboard',
      'product-ranking',
      compactInstant(period.from),
      compactInstant(period.to),
      input.metric,
      `top${input.top}`,
      filenameMethod(method),
    ]),
    body: serializeCsv(
      metadata,
      ['position', 'productId', 'name', 'nameSource', 'unitsSold', 'totalCents'],
      rows,
    ),
  };
}

export type NoMovementExportItem = {
  productId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  isAvailable: boolean;
  createdAt: string;
  createdAtLocal: string;
};

export function buildNoMovementCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  definition: string,
  items: NoMovementExportItem[],
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('no-movement-products-export', period, method, generatedAt),
    ['universe.asOf', period.to.toISOString()],
    ['universe.asOfLocal', formatLocalDateTime(period.to)],
    ['universe.definition', definition],
    ['universe.includesUnavailable', 'true'],
    ['totalNoMovementProducts', String(items.length)],
    ...footerMetadata(items.length, NO_MOVEMENT_EXPORT_MAX_ROWS),
  ];
  const rows = items.map((item) => [
    item.productId,
    text(item.name),
    item.categoryId,
    text(item.categoryName),
    String(item.isAvailable),
    item.createdAt,
    item.createdAtLocal,
  ]);
  return {
    filename: filename([
      'dashboard',
      'no-movement',
      compactInstant(period.from),
      compactInstant(period.to),
      filenameMethod(method),
    ]),
    body: serializeCsv(
      metadata,
      [
        'productId',
        'name',
        'categoryId',
        'categoryName',
        'isAvailable',
        'createdAtUtc',
        'createdAtLocal',
      ],
      rows,
    ),
  };
}

export type CategoryExportItem = {
  categoryId: string;
  name: string;
  isActive: boolean;
  unitsSold: string;
  totalCents: string;
  sharePercent: string;
};

export function buildCategoryCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  input: {
    metric: 'units' | 'amount';
    denominatorUnitsSold: string;
    denominatorTotalCents: string;
    totalCategories: string;
    items: CategoryExportItem[];
  },
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('category-participation-export', period, method, generatedAt),
    ['metric', input.metric],
    ['metricLabel', input.metric === 'units' ? 'Unidades' : 'Importe'],
    ['denominator.unitsSold', input.denominatorUnitsSold],
    ['denominator.totalCents', input.denominatorTotalCents],
    ['denominator.totalCentsLabel', formatCentsReport(input.denominatorTotalCents)],
    ['totalCategories', input.totalCategories],
    ...footerMetadata(input.items.length, CATEGORY_EXPORT_MAX_ROWS),
  ];
  const rows = input.items.map((item) => [
    item.categoryId,
    text(item.name),
    String(item.isActive),
    item.unitsSold,
    item.totalCents,
    item.sharePercent,
  ]);
  return {
    filename: filename([
      'dashboard',
      'category-participation',
      compactInstant(period.from),
      compactInstant(period.to),
      input.metric,
      filenameMethod(method),
    ]),
    body: serializeCsv(
      metadata,
      ['categoryId', 'name', 'isActive', 'unitsSold', 'totalCents', 'sharePercent'],
      rows,
    ),
  };
}

function reportFilename(
  name: string,
  period: Period,
  method: Method | undefined,
  extension: 'csv' | 'pdf',
): string {
  return `${[
    'reporte',
    name,
    compactInstant(period.from),
    compactInstant(period.to),
    filenameMethod(method),
  ].join('-')}.${extension}`;
}

function reportRequest(
  name: string,
  period: Period,
  method: Method | undefined,
): Pick<CsvExport, 'filename'> {
  return { filename: reportFilename(name, period, method, 'csv') };
}

export function buildSalesReportCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  data: SalesExportData,
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('sales-export', period, method, generatedAt),
    ['reportFormat', 'report-v1'],
    ['rowOrder', ROW_ORDER],
    ['orderStatusScope', 'current-at-generation'],
    ['totals.totalCents', data.totals.totalCents.toString()],
    ['totals.unitsSold', data.totals.unitsSold.toString()],
    ['totals.lineCount', data.totals.lineCount.toString()],
  ];
  const summary: CsvMetadata = [
    ['Ventas registradas', formatCentsReport(data.totals.totalCents.toString())],
    ['Tickets', String(data.rows.length)],
    ['Unidades vendidas', data.totals.unitsSold.toString()],
    ['Líneas de venta', data.totals.lineCount.toString()],
  ];
  const rows = data.rows.map((row) => [
    text(row.saleNumber),
    text(`#${row.orderId}`),
    formatLocalDateTime(row.soldAtUtc),
    methodLabelEs(row.method === 'CASH' || row.method === 'STRIPE' ? row.method : undefined),
    formatCentsReport(row.totalCents),
    text(row.ticketItems),
  ]);
  return {
    ...reportRequest('ventas', period, method),
    body: serializeCsvReport(
      'Reporte de ventas',
      metadata,
      summary,
      ['Venta', 'Orden', 'Fecha', 'Método', 'Importe', 'Ticket'],
      rows,
    ),
  };
}

/** Misma tabla que el reporte CSV, en PDF paginado y legible. */
export function buildSalesReportPdf(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  data: SalesExportData,
): CsvExport {
  const metadata = [
    `Periodo: ${formatLocalDateTime(period.from)} – ${formatLocalDateTime(period.to)} (${TIME_ZONE})`,
    `Método de pago: ${methodLabelEs(method)}`,
    `Generado: ${formatLocalDateTime(generatedAt)}`,
  ];
  const summary = [
    `Ventas registradas: ${formatCentsReport(data.totals.totalCents.toString())}`,
    `Tickets: ${data.rows.length}`,
    `Unidades vendidas: ${data.totals.unitsSold.toString()}`,
    `Líneas de venta: ${data.totals.lineCount.toString()}`,
  ];
  const rows = data.rows.map((row) => [
    row.saleNumber,
    `#${row.orderId}`,
    formatLocalDateTime(row.soldAtUtc),
    methodLabelEs(row.method === 'CASH' || row.method === 'STRIPE' ? row.method : undefined),
    formatCentsReport(row.totalCents),
    row.ticketItems.length > 0 ? row.ticketItems : 'Sin artículos',
  ]);
  return {
    filename: reportFilename('ventas', period, method, 'pdf'),
    body: serializePdfReport({
      title: 'Reporte de ventas',
      metadata,
      summary,
      headers: ['Venta', 'Orden', 'Fecha', 'Método', 'Importe', 'Ticket'],
      rows,
      columnRatios: SALES_PDF_COLUMN_RATIOS,
    }),
  };
}

function percentOf(value: bigint, total: bigint): string {
  if (total <= 0n) return '0.00';
  const hundredths = (value * 10000n + total / 2n) / total;
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, '0')}`;
}

function averageTicketLabel(totalCents: bigint, ticketCount: bigint): string {
  if (ticketCount <= 0n) return formatCentsReport('0');
  return formatCentsReport(((totalCents + ticketCount / 2n) / ticketCount).toString());
}

const SERIES_REPORT_HEADERS = [
  '#',
  'Inicio local',
  'Fin local',
  'Importe (MXN)',
  'Tickets',
  'Unidades',
  'Ticket promedio',
  'Participación',
  'Parcial',
] as const;

const SERIES_PDF_COLUMN_RATIOS = [0.05, 0.145, 0.145, 0.13, 0.09, 0.09, 0.13, 0.12, 0.1] as const;

function seriesReportRows(items: SeriesExportItem[], totalCents: bigint): string[][] {
  return items.map((item, index) => {
    const cents = BigInt(item.totalCents);
    return [
      String(index + 1),
      formatLocalDateTime(item.start),
      formatLocalDateTime(item.end),
      formatCentsReport(item.totalCents),
      item.ticketCount,
      item.unitsSold,
      averageTicketLabel(cents, BigInt(item.ticketCount)),
      `${percentOf(cents, totalCents)}%`,
      booleanLabel(item.partial),
    ];
  });
}

export function buildSeriesReportCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  granularity: 'hour' | 'day',
  items: SeriesExportItem[],
): CsvExport {
  const totals = items.reduce(
    (accumulated, item) => ({
      totalCents: accumulated.totalCents + BigInt(item.totalCents),
      ticketCount: accumulated.ticketCount + BigInt(item.ticketCount),
      unitsSold: accumulated.unitsSold + BigInt(item.unitsSold),
    }),
    { totalCents: 0n, ticketCount: 0n, unitsSold: 0n },
  );
  const active = items.filter(
    (item) => BigInt(item.totalCents) > 0n || BigInt(item.ticketCount) > 0n,
  );
  const visible = active.length > 0 ? active : items.slice(0, 1);
  const metadata: CsvMetadata = [
    ...commonMetadata('sales-series-export', period, method, generatedAt),
    ['reportFormat', 'report-v2'],
    ['granularity', granularity],
    ['granularityLabel', granularity === 'hour' ? 'Por hora' : 'Por día'],
    ['bucketCount', String(items.length)],
    ['activeBucketCount', String(active.length)],
    ['totals.totalCents', totals.totalCents.toString()],
    ['totals.ticketCount', totals.ticketCount.toString()],
    ['totals.unitsSold', totals.unitsSold.toString()],
  ];
  const summary: CsvMetadata = [
    ['Importe total', formatCentsReport(totals.totalCents.toString())],
    ['Tickets totales', totals.ticketCount.toString()],
    ['Unidades vendidas', totals.unitsSold.toString()],
    ['Intervalos con ventas', `${active.length} de ${items.length}`],
    ['Ticket promedio', averageTicketLabel(totals.totalCents, totals.ticketCount)],
    [
      'Importe promedio por intervalo con ventas',
      active.length > 0
        ? formatCentsReport((totals.totalCents / BigInt(active.length)).toString())
        : formatCentsReport('0'),
    ],
  ];
  return {
    ...reportRequest('serie-ventas', period, method),
    body: serializeCsvReport(
      'Reporte de serie de ventas',
      metadata,
      summary,
      SERIES_REPORT_HEADERS,
      seriesReportRows(visible, totals.totalCents),
    ),
  };
}

/** Misma tabla del reporte de serie, en PDF paginado. */
export function buildSeriesReportPdf(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  granularity: 'hour' | 'day',
  items: SeriesExportItem[],
): CsvExport {
  const totals = items.reduce(
    (accumulated, item) => ({
      totalCents: accumulated.totalCents + BigInt(item.totalCents),
      ticketCount: accumulated.ticketCount + BigInt(item.ticketCount),
      unitsSold: accumulated.unitsSold + BigInt(item.unitsSold),
    }),
    { totalCents: 0n, ticketCount: 0n, unitsSold: 0n },
  );
  const active = items.filter(
    (item) => BigInt(item.totalCents) > 0n || BigInt(item.ticketCount) > 0n,
  );
  const visible = active.length > 0 ? active : items.slice(0, 1);
  return {
    filename: reportFilename('serie-ventas', period, method, 'pdf'),
    body: serializePdfReport({
      title: 'Reporte de serie de ventas',
      metadata: [
        `Periodo: ${formatLocalDateTime(period.from)} – ${formatLocalDateTime(period.to)} (${TIME_ZONE})`,
        `Método de pago: ${methodLabelEs(method)}`,
        `Granularidad: ${granularity === 'hour' ? 'Por hora' : 'Por día'}`,
        `Generado: ${formatLocalDateTime(generatedAt)}`,
      ],
      summary: [
        `Importe total: ${formatCentsReport(totals.totalCents.toString())}`,
        `Tickets totales: ${totals.ticketCount.toString()}`,
        `Unidades vendidas: ${totals.unitsSold.toString()}`,
        `Intervalos con ventas: ${active.length} de ${items.length}`,
        `Ticket promedio: ${averageTicketLabel(totals.totalCents, totals.ticketCount)}`,
      ],
      headers: [...SERIES_REPORT_HEADERS],
      rows: seriesReportRows(visible, totals.totalCents),
      columnRatios: SERIES_PDF_COLUMN_RATIOS,
    }),
  };
}

export function buildRankingReportCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  input: {
    metric: 'units' | 'amount';
    direction: 'top' | 'bottom';
    top: string;
    matchedProductCount: string;
    matchedUnitsSold: string;
    matchedTotalCents: string;
    items: RankingExportItem[];
  },
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('product-ranking-export', period, method, generatedAt),
    ['reportFormat', 'report-v1'],
    ['metric', input.metric],
    ['metricLabel', input.metric === 'units' ? 'Unidades' : 'Importe'],
    ['direction', input.direction],
    ['directionLabel', input.direction === 'top' ? 'Más vendidos' : 'Menos vendidos'],
    ['top', input.top],
    ['matchedProductCount', input.matchedProductCount],
    ['matchedTotals.unitsSold', input.matchedUnitsSold],
    ['matchedTotals.totalCents', input.matchedTotalCents],
  ];
  const summary: CsvMetadata = [
    ['Productos en el conjunto', input.matchedProductCount],
    ['Unidades del conjunto', input.matchedUnitsSold],
    ['Importe del conjunto', formatCentsReport(input.matchedTotalCents)],
    [
      'Corte',
      `${input.direction === 'top' ? 'Más vendidos' : 'Menos vendidos'} · Top ${input.top}`,
    ],
  ];
  const rows = input.items.map((item, index) => [
    String(index + 1),
    text(item.name),
    nameSourceLabel(item.nameSource),
    item.unitsSold,
    formatCentsReport(item.totalCents),
  ]);
  return {
    ...reportRequest('ranking-productos', period, method),
    body: serializeCsvReport(
      'Reporte de ranking de productos',
      metadata,
      summary,
      ['#', 'Producto', 'Origen del nombre', 'Unidades', 'Importe (MXN)'],
      rows,
    ),
  };
}

export function buildNoMovementReportCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  definition: string,
  items: NoMovementExportItem[],
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('no-movement-products-export', period, method, generatedAt),
    ['reportFormat', 'report-v1'],
    ['universe.asOf', period.to.toISOString()],
    ['universe.asOfLocal', formatLocalDateTime(period.to)],
    ['universe.definition', definition],
    ['totalNoMovementProducts', String(items.length)],
  ];
  const summary: CsvMetadata = [
    ['Productos sin movimiento', String(items.length)],
    ['Universo', 'Productos activos elegibles sin ventas en el periodo'],
    ['Corte', formatLocalDateTime(period.to)],
  ];
  const rows = items.map((item, index) => [
    String(index + 1),
    text(item.name),
    text(item.categoryName),
    booleanLabel(item.isAvailable),
    formatLocalDateTime(item.createdAt),
  ]);
  return {
    ...reportRequest('sin-movimiento', period, method),
    body: serializeCsvReport(
      'Reporte de productos sin movimiento',
      metadata,
      summary,
      ['#', 'Producto', 'Categoría', 'Disponible', 'Alta local'],
      rows,
    ),
  };
}

export function buildCategoryReportCsv(
  period: Period,
  method: Method | undefined,
  generatedAt: string,
  input: {
    metric: 'units' | 'amount';
    denominatorUnitsSold: string;
    denominatorTotalCents: string;
    totalCategories: string;
    items: CategoryExportItem[];
  },
): CsvExport {
  const metadata: CsvMetadata = [
    ...commonMetadata('category-participation-export', period, method, generatedAt),
    ['reportFormat', 'report-v1'],
    ['metric', input.metric],
    ['metricLabel', input.metric === 'units' ? 'Unidades' : 'Importe'],
    ['denominator.unitsSold', input.denominatorUnitsSold],
    ['denominator.totalCents', input.denominatorTotalCents],
    ['totalCategories', input.totalCategories],
  ];
  const summary: CsvMetadata = [
    ['Categorías', input.totalCategories],
    ['Unidades de la base', input.denominatorUnitsSold],
    ['Importe de la base', formatCentsReport(input.denominatorTotalCents)],
    ['Métrica', input.metric === 'units' ? 'Unidades' : 'Importe'],
  ];
  const rows = input.items.map((item, index) => [
    String(index + 1),
    text(item.name),
    booleanLabel(item.isActive),
    item.unitsSold,
    formatCentsReport(item.totalCents),
    `${item.sharePercent}%`,
  ]);
  return {
    ...reportRequest('participacion-categorias', period, method),
    body: serializeCsvReport(
      'Reporte de participación por categorías',
      metadata,
      summary,
      ['#', 'Categoría', 'Activa', 'Unidades', 'Importe (MXN)', 'Participación'],
      rows,
    ),
  };
}
