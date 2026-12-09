import ExcelJS from 'exceljs';
import type { ExecutiveReportOverview } from './reports.service.js';
import type { ReportSection } from './reports.validation.js';

const TIME_ZONE = 'America/Tijuana';

const COLORS = {
  navy: 'FF0F172A',
  coffee: 'FF1E293B',
  coffeeLight: 'FFEFF6FF',
  slateHeader: 'FF1E293B',
  slateMuted: 'FF64748B',
  zebra: 'FFF8FAFC',
  border: 'FFCBD5E1',
  white: 'FFFFFFFF',
  positiveBg: 'FFECFDF5',
  positiveText: 'FF047857',
  negativeBg: 'FFFEF2F2',
  negativeText: 'FFB91C1C',
  accentBg: 'FFEFF6FF',
  accentText: 'FF1D4ED8',
};

const CURRENCY_FMT = '"$"#,##0.00';
const INT_FMT = '#,##0';
const PCT_FMT = '0.00%';

const LOCAL_DT = new Intl.DateTimeFormat('es-MX', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function fmtDateTime(iso: string): string {
  return LOCAL_DT.format(new Date(iso));
}

function centsToPesos(cents: string | null): number {
  if (!cents) return 0;
  return Number(cents) / 100;
}

function methodLabel(method: 'CASH' | 'STRIPE' | null): string {
  if (method === 'CASH') return 'Efectivo';
  if (method === 'STRIPE') return 'Tarjeta (Stripe)';
  return 'Todos';
}

function sourceLabel(source: 'MOBILE' | 'CASHIER' | null): string {
  if (source === 'MOBILE') return 'App Móvil';
  if (source === 'CASHIER') return 'Caja (POS)';
  return 'Todos';
}

function formatPrepTime(seconds: number | null): string {
  if (seconds === null) return 'Sin datos';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function styleBanner(sheet: ExcelJS.Worksheet, title: string, subtitle: string, colCount: number) {
  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `COFFEE'S POS — ${title}`;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(2, 1, 2, colCount);
  const subCell = sheet.getCell(2, 1);
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.coffee } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;
}

function styleTableHeader(row: ExcelJS.Row) {
  row.height = 22;
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.slateHeader } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'medium', color: { argb: COLORS.navy } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function styleDataRow(row: ExcelJS.Row, isEven: boolean) {
  row.height = 19;
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.navy } };
    if (isEven) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebra } };
    }
    cell.border = {
      top: { style: 'hair', color: { argb: COLORS.border } },
      bottom: { style: 'hair', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function styleTotalsRow(row: ExcelJS.Row) {
  row.height = 22;
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.coffeeLight } };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.coffee } },
      bottom: { style: 'double', color: { argb: COLORS.navy } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function styleSectionTitle(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  label: string,
  cols: number,
) {
  sheet.mergeCells(rowNumber, 1, rowNumber, cols);
  const cell = sheet.getCell(rowNumber, 1);
  cell.value = label;
  cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.coffee } };
  cell.border = { bottom: { style: 'medium', color: { argb: COLORS.coffee } } };
  sheet.getRow(rowNumber).height = 22;
}

export async function buildExecutiveReportXlsx(
  data: ExecutiveReportOverview,
  options: { sections: ReportSection[]; title: string; actorName: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Coffee's POS — Sistema Administrativo";
  wb.created = new Date(data.generatedAt);
  wb.modified = new Date(data.generatedAt);

  const periodSubtitle = `Periodo: ${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})  |  Generado: ${fmtDateTime(data.generatedAt)}`;
  const include = new Set<ReportSection>(options.sections);

  // ═══════════════════════════════════════════════════════════════════════════
  // HOJA 1: RESUMEN EJECUTIVO
  // ═══════════════════════════════════════════════════════════════════════════
  if (include.has('resumen') || include.size === 0) {
    const ws = wb.addWorksheet('Resumen Ejecutivo', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
    });
    ws.columns = [
      { width: 28 },
      { width: 20 },
      { width: 20 },
      { width: 18 },
      { width: 18 },
      { width: 24 },
    ];
    styleBanner(ws, options.title, periodSubtitle, 6);

    // Filtros aplicados
    styleSectionTitle(ws, 4, 'Parámetros y Filtros Aplicados', 6);
    const metaPairs: [string, string, string, string][] = [
      [
        'Método de pago',
        methodLabel(data.filters.method),
        'Canal de venta',
        sourceLabel(data.filters.source),
      ],
      [
        'Categoría',
        data.filters.categoryName ?? 'Todas',
        'Producto',
        data.filters.productName ?? 'Todos',
      ],
      [
        'Cajero / Staff',
        data.filters.cashierName ?? 'Todos',
        'Granularidad',
        data.filters.granularity === 'hour' ? 'Por hora' : 'Por día',
      ],
      ['Emitido por', options.actorName, 'Moneda', data.currency],
    ];
    metaPairs.forEach((pair, idx) => {
      const r = ws.getRow(5 + idx);
      r.values = [pair[0], pair[1], '', pair[2], pair[3], ''];
      r.height = 18;
      [1, 4].forEach((c) => {
        const cell = r.getCell(c);
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.slateMuted } };
      });
      [2, 5].forEach((c) => {
        const cell = r.getCell(c);
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } };
      });
    });

    // KPIs Principales con comparativa
    styleSectionTitle(ws, 10, 'Indicadores Clave de Desempeño (KPIs)', 6);
    const kpiHeader = ws.getRow(11);
    kpiHeader.values = [
      'Indicador',
      'Periodo Actual',
      'Periodo Anterior',
      'Variación',
      '% Cambio',
      'Observación',
    ];
    styleTableHeader(kpiHeader);

    const kpiRows: Array<{
      label: string;
      curr: number | string;
      prev: number | string;
      diff: number | string;
      pct: number | null;
      fmt: string | null;
      note: string;
    }> = [
      {
        label: 'Ventas Brutas (MXN)',
        curr: centsToPesos(data.kpis.grossSalesCents),
        prev: centsToPesos(data.kpis.comparison.grossSalesCents.previous),
        diff: centsToPesos(data.kpis.comparison.grossSalesCents.change),
        pct:
          data.kpis.comparison.grossSalesCents.changePercent !== null
            ? Number(data.kpis.comparison.grossSalesCents.changePercent) / 100
            : null,
        fmt: CURRENCY_FMT,
        note: 'Total cobrado antes de reembolsos',
      },
      {
        label: 'Reembolsos Aplicados (MXN)',
        curr: centsToPesos(data.kpis.refundsCents),
        prev: '—',
        diff: '—',
        pct: null,
        fmt: CURRENCY_FMT,
        note: 'Devoluciones exitosas del periodo',
      },
      {
        label: 'Ventas Netas (MXN)',
        curr: centsToPesos(data.kpis.netSalesCents),
        prev: centsToPesos(data.kpis.comparison.netSalesCents.previous),
        diff: centsToPesos(data.kpis.comparison.netSalesCents.change),
        pct:
          data.kpis.comparison.netSalesCents.changePercent !== null
            ? Number(data.kpis.comparison.netSalesCents.changePercent) / 100
            : null,
        fmt: CURRENCY_FMT,
        note: 'Ventas brutas menos reembolsos',
      },
      {
        label: 'Tickets / Transacciones',
        curr: Number(data.kpis.ticketCount),
        prev: Number(data.kpis.comparison.ticketCount.previous),
        diff: Number(data.kpis.comparison.ticketCount.change),
        pct:
          data.kpis.comparison.ticketCount.changePercent !== null
            ? Number(data.kpis.comparison.ticketCount.changePercent) / 100
            : null,
        fmt: INT_FMT,
        note: 'Ventas pagadas confirmadas',
      },
      {
        label: 'Ticket Promedio (MXN)',
        curr: centsToPesos(data.kpis.averageTicketCents),
        prev: centsToPesos(data.kpis.comparison.averageTicketCents.previous),
        diff: centsToPesos(data.kpis.comparison.averageTicketCents.change),
        pct:
          data.kpis.comparison.averageTicketCents.changePercent !== null
            ? Number(data.kpis.comparison.averageTicketCents.changePercent) / 100
            : null,
        fmt: CURRENCY_FMT,
        note: 'Ingreso promedio por ticket',
      },
      {
        label: 'Unidades Vendidas',
        curr: Number(data.kpis.unitsSold),
        prev: Number(data.kpis.comparison.unitsSold.previous),
        diff: Number(data.kpis.comparison.unitsSold.change),
        pct:
          data.kpis.comparison.unitsSold.changePercent !== null
            ? Number(data.kpis.comparison.unitsSold.changePercent) / 100
            : null,
        fmt: INT_FMT,
        note: 'Artículos totales entregados',
      },
      {
        label: 'Tiempo Promedio de Preparación',
        curr: formatPrepTime(data.kpis.avgPrepSeconds),
        prev: '—',
        diff: '—',
        pct: null,
        fmt: null,
        note: 'De pago confirmado a orden lista',
      },
      {
        label: 'Órdenes Expiradas / Abandono',
        curr: `${data.kpis.expiredOrdersCount} (${data.kpis.abandonedRatePercent}%)`,
        prev: '—',
        diff: '—',
        pct: null,
        fmt: null,
        note: `Sobre ${data.kpis.totalOrdersCount} órdenes creadas`,
      },
    ];

    kpiRows.forEach((item, idx) => {
      const row = ws.getRow(12 + idx);
      row.values = [
        item.label,
        item.curr,
        item.prev,
        item.diff,
        item.pct !== null ? item.pct : 'Sin base',
        item.note,
      ];
      styleDataRow(row, idx % 2 === 1);
      row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } };
      if (item.fmt) {
        if (typeof item.curr === 'number') row.getCell(2).numFmt = item.fmt;
        if (typeof item.prev === 'number') row.getCell(3).numFmt = item.fmt;
        if (typeof item.diff === 'number') row.getCell(4).numFmt = item.fmt;
      }
      if (item.pct !== null) {
        const pctCell = row.getCell(5);
        pctCell.numFmt = PCT_FMT;
        const isPos = item.pct >= 0;
        pctCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isPos ? COLORS.positiveBg : COLORS.negativeBg },
        };
        pctCell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: isPos ? COLORS.positiveText : COLORS.negativeText },
        };
      }
    });

    // Mezcla por Método de Pago y Canal
    styleSectionTitle(ws, 22, 'Distribución por Método de Pago y Canal de Venta', 6);
    const mixHeader = ws.getRow(23);
    mixHeader.values = ['Dimensión', 'Segmento', 'Tickets', 'Importe (MXN)', 'Participación', ''];
    styleTableHeader(mixHeader);

    const mixData = [
      [
        'Método de Pago',
        'Efectivo',
        Number(data.paymentMix.cashCount),
        centsToPesos(data.paymentMix.cashCents),
        Number(data.paymentMix.cashSharePercent) / 100,
      ],
      [
        'Método de Pago',
        'Tarjeta (Stripe)',
        Number(data.paymentMix.stripeCount),
        centsToPesos(data.paymentMix.stripeCents),
        Number(data.paymentMix.stripeSharePercent) / 100,
      ],
      [
        'Canal de Venta',
        'Caja (POS)',
        Number(data.sourceMix.cashierCount),
        centsToPesos(data.sourceMix.cashierCents),
        Number(data.sourceMix.cashierSharePercent) / 100,
      ],
      [
        'Canal de Venta',
        'App Móvil',
        Number(data.sourceMix.mobileCount),
        centsToPesos(data.sourceMix.mobileCents),
        Number(data.sourceMix.mobileSharePercent) / 100,
      ],
    ];
    mixData.forEach((m, idx) => {
      const r = ws.getRow(24 + idx);
      r.values = [...m, ''];
      styleDataRow(r, idx % 2 === 1);
      r.getCell(3).numFmt = INT_FMT;
      r.getCell(4).numFmt = CURRENCY_FMT;
      r.getCell(5).numFmt = PCT_FMT;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HOJA 2: SERIE DE VENTAS (con fórmulas Excel nativas)
  // ═══════════════════════════════════════════════════════════════════════════
  if (include.has('serie')) {
    const ws = wb.addWorksheet('Serie de Ventas', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
    });
    ws.columns = [
      { width: 8 },
      { width: 22 },
      { width: 22 },
      { width: 18 },
      { width: 12 },
      { width: 12 },
      { width: 18 },
      { width: 15 },
      { width: 18 },
    ];
    styleBanner(
      ws,
      `Serie de Ventas (${data.series.granularity === 'hour' ? 'Por Hora' : 'Por Día'})`,
      periodSubtitle,
      9,
    );

    const header = ws.getRow(4);
    header.values = [
      '#',
      'Inicio Local',
      'Fin Local',
      'Importe (MXN)',
      'Tickets',
      'Unidades',
      'Ticket Promedio',
      '% Participación',
      'Periodo Anterior (MXN)',
    ];
    styleTableHeader(header);

    const startRow = 5;
    const totalRowIndex = startRow + data.series.buckets.length;
    data.series.buckets.forEach((bucket, idx) => {
      const rNum = startRow + idx;
      const row = ws.getRow(rNum);
      row.values = [
        idx + 1,
        fmtDateTime(bucket.start),
        fmtDateTime(bucket.end),
        centsToPesos(bucket.totalCents),
        Number(bucket.ticketCount),
        Number(bucket.unitsSold),
        { formula: `IF(E${rNum}>0, D${rNum}/E${rNum}, 0)` },
        { formula: `IF($D$${totalRowIndex}>0, D${rNum}/$D$${totalRowIndex}, 0)` },
        bucket.previousTotalCents !== null ? centsToPesos(bucket.previousTotalCents) : 0,
      ];
      styleDataRow(row, idx % 2 === 1);
      row.getCell(1).numFmt = INT_FMT;
      row.getCell(4).numFmt = CURRENCY_FMT;
      row.getCell(5).numFmt = INT_FMT;
      row.getCell(6).numFmt = INT_FMT;
      row.getCell(7).numFmt = CURRENCY_FMT;
      row.getCell(8).numFmt = PCT_FMT;
      row.getCell(9).numFmt = CURRENCY_FMT;
    });

    const totalsRow = ws.getRow(totalRowIndex);
    const lastDataRow = Math.max(startRow, totalRowIndex - 1);
    totalsRow.values = [
      '',
      'TOTALES DEL PERIODO',
      `${data.series.buckets.length} intervalos`,
      data.series.buckets.length > 0 ? { formula: `SUM(D${startRow}:D${lastDataRow})` } : 0,
      data.series.buckets.length > 0 ? { formula: `SUM(E${startRow}:E${lastDataRow})` } : 0,
      data.series.buckets.length > 0 ? { formula: `SUM(F${startRow}:F${lastDataRow})` } : 0,
      { formula: `IF(E${totalRowIndex}>0, D${totalRowIndex}/E${totalRowIndex}, 0)` },
      1,
      data.series.buckets.length > 0 ? { formula: `SUM(I${startRow}:I${lastDataRow})` } : 0,
    ];
    styleTotalsRow(totalsRow);
    totalsRow.getCell(4).numFmt = CURRENCY_FMT;
    totalsRow.getCell(5).numFmt = INT_FMT;
    totalsRow.getCell(6).numFmt = INT_FMT;
    totalsRow.getCell(7).numFmt = CURRENCY_FMT;
    totalsRow.getCell(8).numFmt = PCT_FMT;
    totalsRow.getCell(9).numFmt = CURRENCY_FMT;

    ws.autoFilter = { from: 'A4', to: `I${lastDataRow}` };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HOJA 3: DETALLE DE VENTAS
  // ═══════════════════════════════════════════════════════════════════════════
  if (include.has('ventas')) {
    const ws = wb.addWorksheet('Detalle de Ventas', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
    });
    ws.columns = [
      { width: 16 },
      { width: 14 },
      { width: 18 },
      { width: 15 },
      { width: 13 },
      { width: 20 },
      { width: 20 },
      { width: 11 },
      { width: 16 },
      { width: 42 },
    ];
    styleBanner(ws, 'Detalle de Ventas Registradas', periodSubtitle, 10);

    const header = ws.getRow(4);
    header.values = [
      'No. Venta',
      'Folio Orden',
      'Fecha (Local)',
      'Método Pago',
      'Canal',
      'Cajero / Staff',
      'Cliente',
      'Unidades',
      'Importe (MXN)',
      'Artículos del Ticket',
    ];
    styleTableHeader(header);

    const startRow = 5;
    data.recentSales.forEach((sale, idx) => {
      const row = ws.getRow(startRow + idx);
      row.values = [
        sale.saleNumber,
        sale.folio,
        sale.soldAtLocal,
        methodLabel(sale.method),
        sourceLabel(sale.source),
        sale.cashierName,
        sale.customerName,
        Number(sale.unitsSold),
        centsToPesos(sale.totalCents),
        sale.ticketItems || 'Sin detalle',
      ];
      styleDataRow(row, idx % 2 === 1);
      row.getCell(8).numFmt = INT_FMT;
      row.getCell(9).numFmt = CURRENCY_FMT;
    });

    const totalRowIdx = startRow + data.recentSales.length;
    const lastRow = Math.max(startRow, totalRowIdx - 1);
    const totalRow = ws.getRow(totalRowIdx);
    totalRow.values = [
      'TOTAL',
      `${data.recentSales.length} tickets`,
      '',
      '',
      '',
      '',
      '',
      data.recentSales.length > 0 ? { formula: `SUM(H${startRow}:H${lastRow})` } : 0,
      data.recentSales.length > 0 ? { formula: `SUM(I${startRow}:I${lastRow})` } : 0,
      '',
    ];
    styleTotalsRow(totalRow);
    totalRow.getCell(8).numFmt = INT_FMT;
    totalRow.getCell(9).numFmt = CURRENCY_FMT;

    if (data.recentSales.length > 0) {
      ws.autoFilter = { from: 'A4', to: `J${lastRow}` };
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HOJA 4: PRODUCTOS Y CATEGORÍAS
  // ═══════════════════════════════════════════════════════════════════════════
  if (include.has('productos') || include.has('categorias')) {
    const ws = wb.addWorksheet('Productos y Categorías', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
    });
    ws.columns = [
      { width: 8 },
      { width: 32 },
      { width: 22 },
      { width: 14 },
      { width: 18 },
      { width: 16 },
    ];
    styleBanner(ws, 'Desempeño de Productos y Categorías', periodSubtitle, 6);

    let cursor = 4;
    if (include.has('productos')) {
      styleSectionTitle(ws, cursor, 'Ranking de Productos Más Vendidos', 6);
      cursor += 1;
      const pHeader = ws.getRow(cursor);
      pHeader.values = [
        '#',
        'Producto',
        'Categoría',
        'Unidades',
        'Importe (MXN)',
        '% Participación',
      ];
      styleTableHeader(pHeader);
      cursor += 1;

      const pStart = cursor;
      data.topProducts.forEach((p, idx) => {
        const row = ws.getRow(cursor);
        row.values = [
          idx + 1,
          p.name,
          p.categoryName,
          Number(p.unitsSold),
          centsToPesos(p.totalCents),
          Number(p.sharePercent) / 100,
        ];
        styleDataRow(row, idx % 2 === 1);
        row.getCell(4).numFmt = INT_FMT;
        row.getCell(5).numFmt = CURRENCY_FMT;
        row.getCell(6).numFmt = PCT_FMT;
        cursor += 1;
      });
      if (data.topProducts.length > 0) {
        const tRow = ws.getRow(cursor);
        tRow.values = [
          '',
          'TOTAL TOP PRODUCTOS',
          `${data.topProducts.length} productos`,
          { formula: `SUM(D${pStart}:D${cursor - 1})` },
          { formula: `SUM(E${pStart}:E${cursor - 1})` },
          1,
        ];
        styleTotalsRow(tRow);
        tRow.getCell(4).numFmt = INT_FMT;
        tRow.getCell(5).numFmt = CURRENCY_FMT;
        tRow.getCell(6).numFmt = PCT_FMT;
        cursor += 2;
      } else {
        cursor += 1;
      }
    }

    if (include.has('categorias')) {
      styleSectionTitle(ws, cursor, 'Participación por Categoría', 6);
      cursor += 1;
      const cHeader = ws.getRow(cursor);
      cHeader.values = ['#', 'Categoría', 'Estado', 'Unidades', 'Importe (MXN)', '% Participación'];
      styleTableHeader(cHeader);
      cursor += 1;

      const cStart = cursor;
      data.categoryParticipation.forEach((c, idx) => {
        const row = ws.getRow(cursor);
        row.values = [
          idx + 1,
          c.name,
          c.isActive ? 'Activa' : 'Inactiva',
          Number(c.unitsSold),
          centsToPesos(c.totalCents),
          Number(c.sharePercent) / 100,
        ];
        styleDataRow(row, idx % 2 === 1);
        row.getCell(4).numFmt = INT_FMT;
        row.getCell(5).numFmt = CURRENCY_FMT;
        row.getCell(6).numFmt = PCT_FMT;
        cursor += 1;
      });
      if (data.categoryParticipation.length > 0) {
        const tRow = ws.getRow(cursor);
        tRow.values = [
          '',
          'TOTAL CATEGORÍAS',
          '',
          { formula: `SUM(D${cStart}:D${cursor - 1})` },
          { formula: `SUM(E${cStart}:E${cursor - 1})` },
          1,
        ];
        styleTotalsRow(tRow);
        tRow.getCell(4).numFmt = INT_FMT;
        tRow.getCell(5).numFmt = CURRENCY_FMT;
        tRow.getCell(6).numFmt = PCT_FMT;
        cursor += 2;
      } else {
        cursor += 1;
      }
    }

    if (include.has('productos') && data.noMovementProducts.length > 0) {
      styleSectionTitle(
        ws,
        cursor,
        `Alerta: Productos Sin Movimiento en el Periodo (${data.noMovementProducts.length})`,
        6,
      );
      cursor += 1;
      const nHeader = ws.getRow(cursor);
      nHeader.values = [
        '#',
        'Producto',
        'Categoría',
        'Disponibilidad',
        'Precio Base (MXN)',
        'Estado',
      ];
      styleTableHeader(nHeader);
      cursor += 1;

      data.noMovementProducts.forEach((p, idx) => {
        const row = ws.getRow(cursor);
        row.values = [
          idx + 1,
          p.name,
          p.categoryName,
          p.isAvailable ? 'Disponible' : 'Agotado',
          centsToPesos(p.basePriceCents),
          'Sin ventas',
        ];
        styleDataRow(row, idx % 2 === 1);
        row.getCell(5).numFmt = CURRENCY_FMT;
        row.getCell(6).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: COLORS.negativeBg },
        };
        row.getCell(6).font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: COLORS.negativeText },
        };
        cursor += 1;
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HOJA 5: CAJEROS Y CORTES DE CAJA
  // ═══════════════════════════════════════════════════════════════════════════
  if (include.has('caja')) {
    const ws = wb.addWorksheet('Cajeros y Caja', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
    });
    ws.columns = [
      { width: 24 },
      { width: 14 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 16 },
    ];
    styleBanner(ws, 'Rendimiento por Cajero y Auditoría de Cortes de Caja', periodSubtitle, 7);

    let cursor = 4;
    styleSectionTitle(ws, cursor, 'Desempeño por Cajero / Canal', 7);
    cursor += 1;
    const ch = ws.getRow(cursor);
    ch.values = [
      'Cajero / Origen',
      'Tickets',
      'Total Cobrado',
      'Efectivo',
      'Tarjeta (Stripe)',
      'Ticket Promedio',
      '% Participación',
    ];
    styleTableHeader(ch);
    cursor += 1;

    data.cashierPerformance.forEach((c, idx) => {
      const row = ws.getRow(cursor);
      row.values = [
        c.cashierName,
        Number(c.ticketCount),
        centsToPesos(c.totalCents),
        centsToPesos(c.cashCents),
        centsToPesos(c.stripeCents),
        centsToPesos(c.averageTicketCents),
        Number(c.sharePercent) / 100,
      ];
      styleDataRow(row, idx % 2 === 1);
      row.getCell(2).numFmt = INT_FMT;
      [3, 4, 5, 6].forEach((col) => {
        row.getCell(col).numFmt = CURRENCY_FMT;
      });
      row.getCell(7).numFmt = PCT_FMT;
      cursor += 1;
    });

    cursor += 1;
    styleSectionTitle(ws, cursor, 'Sesiones y Cortes de Caja del Periodo', 7);
    cursor += 1;
    const sh = ws.getRow(cursor);
    sh.values = [
      'Cajero Responsable',
      'Apertura',
      'Cierre',
      'Fondo Inicial',
      'Efectivo Esperado',
      'Efectivo Contado',
      'Diferencia',
    ];
    styleTableHeader(sh);
    cursor += 1;

    data.cashSessions.forEach((s, idx) => {
      const diff = s.differenceCents !== null ? centsToPesos(s.differenceCents) : null;
      const row = ws.getRow(cursor);
      row.values = [
        s.employeeName,
        fmtDateTime(s.openedAt),
        s.closedAt ? fmtDateTime(s.closedAt) : 'Abierta',
        centsToPesos(s.openingAmountCents),
        s.expectedCashCents !== null ? centsToPesos(s.expectedCashCents) : '—',
        s.countedCashCents !== null ? centsToPesos(s.countedCashCents) : '—',
        diff !== null ? diff : '—',
      ];
      styleDataRow(row, idx % 2 === 1);
      row.getCell(4).numFmt = CURRENCY_FMT;
      if (s.expectedCashCents !== null) row.getCell(5).numFmt = CURRENCY_FMT;
      if (s.countedCashCents !== null) row.getCell(6).numFmt = CURRENCY_FMT;
      if (diff !== null) {
        const cell = row.getCell(7);
        cell.numFmt = CURRENCY_FMT;
        const ok = Math.abs(diff) < 0.01;
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: ok ? COLORS.positiveBg : COLORS.negativeBg },
        };
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: ok ? COLORS.positiveText : COLORS.negativeText },
        };
      }
      cursor += 1;
    });
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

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

export async function buildCustomersReportXlsx(
  data: CustomersReportData,
  actorName: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Coffee's POS — Sistema Administrativo";
  wb.created = new Date(data.generatedAt);
  const sub = `Periodo: ${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})  |  Emitido por: ${actorName}`;

  const ws1 = wb.addWorksheet('Resumen de Clientes', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
  });
  ws1.columns = [{ width: 32 }, { width: 22 }, { width: 22 }, { width: 28 }];
  styleBanner(ws1, 'Reporte de Clientes y Consumo', sub, 4);

  styleSectionTitle(ws1, 4, 'Indicadores Clave de Clientes', 4);
  const kh = ws1.getRow(5);
  kh.values = ['Indicador', 'Valor', 'Segmento / Detalle', 'Observación'];
  styleTableHeader(kh);

  const kpiRows: Array<[string, number | string, string, string, string | null]> = [
    [
      'Clientes Registrados Totales',
      Number(data.summary.totalRegisteredCustomers),
      'Base histórica',
      'Cuentas activas en el sistema',
      INT_FMT,
    ],
    [
      'Nuevos Registros en Periodo',
      Number(data.summary.newCustomersInPeriod),
      'Adquisición',
      'Altas dentro del rango',
      INT_FMT,
    ],
    [
      'Clientes Activos en Periodo',
      Number(data.summary.activeCustomersInPeriod),
      'Con al menos 1 compra',
      'Clientes registrados que compraron',
      INT_FMT,
    ],
    [
      'Clientes Recurrentes',
      Number(data.summary.repeatCustomersInPeriod),
      `${data.summary.repeatRatePercent}% tasa recompra`,
      'Más de 1 compra en el periodo',
      INT_FMT,
    ],
    [
      'Consumo Clientes Registrados',
      centsToPesos(data.summary.registeredTotalCents),
      `${data.summary.registeredOrdersCount} órdenes`,
      'Total facturado con cuenta',
      CURRENCY_FMT,
    ],
    [
      'Consumo Invitados / Mostrador',
      centsToPesos(data.summary.guestTotalCents),
      `${data.summary.guestOrdersCount} órdenes`,
      'Ventas sin cuenta vinculada',
      CURRENCY_FMT,
    ],
    [
      'Gasto Promedio por Cliente',
      centsToPesos(data.summary.averageCustomerSpendCents),
      'Ticket acumulado',
      'Promedio por cliente activo',
      CURRENCY_FMT,
    ],
  ];
  kpiRows.forEach((item, idx) => {
    const r = ws1.getRow(6 + idx);
    r.values = [item[0], item[1], item[2], item[3]];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } };
    if (item[4]) r.getCell(2).numFmt = item[4];
  });

  const ws2 = wb.addWorksheet('Ranking de Clientes', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
  });
  ws2.columns = [
    { width: 8 },
    { width: 28 },
    { width: 16 },
    { width: 15 },
    { width: 12 },
    { width: 12 },
    { width: 18 },
    { width: 16 },
    { width: 20 },
  ];
  styleBanner(ws2, 'Ranking de Consumo por Cliente', sub, 9);
  const rh = ws2.getRow(4);
  rh.values = [
    '#',
    'Cliente',
    'No. Cliente',
    'Tipo',
    'Órdenes',
    'Unidades',
    'Total Gastado',
    'Método Pref.',
    'Última Compra',
  ];
  styleTableHeader(rh);
  data.ranking.forEach((c, idx) => {
    const r = ws2.getRow(5 + idx);
    r.values = [
      idx + 1,
      c.customerName,
      c.customerNumber ?? '—',
      c.customerType === 'registered' ? 'Registrado' : 'Invitado',
      Number(c.ordersCount),
      Number(c.unitsSold),
      centsToPesos(c.totalCents),
      c.preferredMethod,
      fmtDateTime(c.lastOrderAt),
    ];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(5).numFmt = INT_FMT;
    r.getCell(6).numFmt = INT_FMT;
    r.getCell(7).numFmt = CURRENCY_FMT;
  });
  if (data.ranking.length > 0) {
    const last = 4 + data.ranking.length;
    const tot = ws2.getRow(last + 1);
    tot.values = [
      '',
      'TOTALES',
      '',
      '',
      { formula: `SUM(E5:E${last})` },
      { formula: `SUM(F5:F${last})` },
      { formula: `SUM(G5:G${last})` },
      '',
      '',
    ];
    styleTotalsRow(tot);
    tot.getCell(5).numFmt = INT_FMT;
    tot.getCell(6).numFmt = INT_FMT;
    tot.getCell(7).numFmt = CURRENCY_FMT;
    ws2.autoFilter = { from: 'A4', to: `I${last}` };
  }

  const ws3 = wb.addWorksheet('Actividad Diaria', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
  });
  ws3.columns = [{ width: 16 }, { width: 18 }, { width: 18 }, { width: 20 }];
  styleBanner(ws3, 'Actividad Diaria de Clientes', sub, 4);
  const dh = ws3.getRow(4);
  dh.values = ['Fecha', 'Nuevos Registros', 'Clientes Activos', 'Importe (MXN)'];
  styleTableHeader(dh);
  data.dailyActivity.forEach((d, idx) => {
    const r = ws3.getRow(5 + idx);
    r.values = [
      d.day,
      Number(d.newRegistrations),
      Number(d.activeCustomers),
      centsToPesos(d.totalCents),
    ];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(2).numFmt = INT_FMT;
    r.getCell(3).numFmt = INT_FMT;
    r.getCell(4).numFmt = CURRENCY_FMT;
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export type OrdersReportData = {
  period: { from: string; to: string };
  generatedAt: string;
  filters: { status: string | null; source: string | null; method: string | null };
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

export async function buildOrdersReportXlsx(
  data: OrdersReportData,
  actorName: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Coffee's POS — Sistema Administrativo";
  wb.created = new Date(data.generatedAt);
  const sub = `Periodo: ${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})  |  Emitido por: ${actorName}`;

  const ws1 = wb.addWorksheet('Resumen de Pedidos', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
  });
  ws1.columns = [{ width: 30 }, { width: 20 }, { width: 30 }];
  styleBanner(ws1, 'Reporte de Pedidos y Tiempos', sub, 3);
  const kh = ws1.getRow(4);
  kh.values = ['Indicador', 'Valor', 'Detalle'];
  styleTableHeader(kh);
  const items: Array<[string, number | string, string, string | null]> = [
    ['Total de Pedidos', data.summary.totalOrders, 'Órdenes creadas en el periodo', INT_FMT],
    ['Pedidos Listos', data.summary.readyCount, 'Completados y entregados', INT_FMT],
    ['En Preparación', data.summary.prepCount, 'Pagados en cocina', INT_FMT],
    ['Pendientes de Pago', data.summary.pendingCount, 'Esperando cobro', INT_FMT],
    ['Expirados', data.summary.expiredCount, 'No pagados a tiempo', INT_FMT],
    [
      'Importe Total',
      centsToPesos(data.summary.totalCents),
      'Suma de pedidos filtrados',
      CURRENCY_FMT,
    ],
    [
      'Tiempo Prep. Promedio',
      formatPrepTime(data.summary.avgPrepSeconds),
      'Pago confirmado a orden lista',
      null,
    ],
  ];
  items.forEach((it, idx) => {
    const r = ws1.getRow(5 + idx);
    r.values = [it[0], it[1], it[2]];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } };
    if (it[3]) r.getCell(2).numFmt = it[3];
  });

  const ws2 = wb.addWorksheet('Detalle de Pedidos', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
  });
  ws2.columns = [
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 24 },
    { width: 16 },
    { width: 16 },
  ];
  styleBanner(ws2, 'Listado Detallado de Pedidos', sub, 8);
  const dh = ws2.getRow(4);
  dh.values = [
    'Folio',
    'Fecha Creación',
    'Estado',
    'Canal',
    'Método',
    'Cliente',
    'Tiempo Prep.',
    'Importe (MXN)',
  ];
  styleTableHeader(dh);
  data.rows.forEach((o, idx) => {
    const r = ws2.getRow(5 + idx);
    r.values = [
      o.folio,
      o.createdAtLocal,
      o.status,
      o.source === 'MOBILE' ? 'App Móvil' : 'Caja POS',
      o.paymentMethod === 'CASH' ? 'Efectivo' : 'Tarjeta',
      o.customerName,
      o.prepSeconds !== null ? formatPrepTime(Number(o.prepSeconds)) : '—',
      centsToPesos(o.totalCents),
    ];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(8).numFmt = CURRENCY_FMT;
  });
  if (data.rows.length > 0) {
    const last = 4 + data.rows.length;
    const tot = ws2.getRow(last + 1);
    tot.values = [
      'TOTAL',
      `${data.rows.length} pedidos`,
      '',
      '',
      '',
      '',
      '',
      { formula: `SUM(H5:H${last})` },
    ];
    styleTotalsRow(tot);
    tot.getCell(8).numFmt = CURRENCY_FMT;
    ws2.autoFilter = { from: 'A4', to: `H${last}` };
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function buildCashReportXlsx(
  sessions: ExecutiveReportOverview['cashSessions'],
  period: { from: string; to: string },
  generatedAt: string,
  actorName: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Coffee's POS — Sistema Administrativo";
  wb.created = new Date(generatedAt);
  const sub = `Periodo: ${fmtDateTime(period.from)} al ${fmtDateTime(period.to)} (${TIME_ZONE})  |  Emitido por: ${actorName}`;

  const ws = wb.addWorksheet('Cortes de Caja', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
  });
  ws.columns = [
    { width: 24 },
    { width: 20 },
    { width: 20 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
  ];
  styleBanner(ws, 'Reporte y Auditoría de Cortes de Caja', sub, 7);
  const h = ws.getRow(4);
  h.values = ['Cajero', 'Apertura', 'Cierre', 'Fondo Inicial', 'Esperado', 'Contado', 'Diferencia'];
  styleTableHeader(h);

  sessions.forEach((s, idx) => {
    const diff = s.differenceCents !== null ? centsToPesos(s.differenceCents) : null;
    const r = ws.getRow(5 + idx);
    r.values = [
      s.employeeName,
      fmtDateTime(s.openedAt),
      s.closedAt ? fmtDateTime(s.closedAt) : 'Abierta',
      centsToPesos(s.openingAmountCents),
      s.expectedCashCents !== null ? centsToPesos(s.expectedCashCents) : '—',
      s.countedCashCents !== null ? centsToPesos(s.countedCashCents) : '—',
      diff !== null ? diff : '—',
    ];
    styleDataRow(r, idx % 2 === 1);
    r.getCell(4).numFmt = CURRENCY_FMT;
    if (s.expectedCashCents !== null) r.getCell(5).numFmt = CURRENCY_FMT;
    if (s.countedCashCents !== null) r.getCell(6).numFmt = CURRENCY_FMT;
    if (diff !== null) {
      const cell = r.getCell(7);
      cell.numFmt = CURRENCY_FMT;
      const ok = Math.abs(diff) < 0.01;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: ok ? COLORS.positiveBg : COLORS.negativeBg },
      };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: ok ? COLORS.positiveText : COLORS.negativeText },
      };
    }
  });

  if (sessions.length > 0) {
    ws.autoFilter = { from: 'A4', to: `G${4 + sessions.length}` };
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
