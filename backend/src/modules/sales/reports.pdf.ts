import PDFDocument from 'pdfkit';
import type { ExecutiveReportOverview } from './reports.service.js';
import type { ReportSection } from './reports.validation.js';

const TIME_ZONE = 'America/Tijuana';

const PALETTE = {
  navy: '#0F172A',
  navyLight: '#1E293B',
  coffee: '#1E293B',
  amber: '#2563EB',
  amberSoft: '#EFF6FF',
  blue: '#2563EB',
  blueSoft: '#DBEAFE',
  teal: '#0F766E',
  slate: '#475569',
  muted: '#64748B',
  border: '#CBD5E1',
  surface: '#F8FAFC',
  white: '#FFFFFF',
  green: '#047857',
  greenSoft: '#ECFDF5',
  red: '#B91C1C',
  redSoft: '#FEF2F2',
};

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

function fmtMoney(cents: string | number | null): string {
  if (cents === null) return '—';
  const val = typeof cents === 'number' ? cents : Number(cents) / 100;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function fmtInt(value: string | number): string {
  return new Intl.NumberFormat('es-MX').format(Number(value));
}

function fmtPrep(seconds: number | null): string {
  if (seconds === null) return 'Sin datos';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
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

function drawCoffeeEmblem(doc: PDFKit.PDFDocument, x: number, y: number) {
  doc.save();
  // Taza minimalista vectorial
  doc.roundedRect(x, y + 6, 18, 15, 3).fill(PALETTE.amber);
  doc
    .moveTo(x + 18, y + 9)
    .bezierCurveTo(x + 24, y + 9, x + 24, y + 17, x + 18, y + 17)
    .lineWidth(2)
    .stroke(PALETTE.amber);
  // Vapor
  doc
    .moveTo(x + 5, y + 3)
    .lineTo(x + 5, y)
    .moveTo(x + 9, y + 4)
    .lineTo(x + 9, y - 1)
    .moveTo(x + 13, y + 3)
    .lineTo(x + 13, y)
    .lineWidth(1.4)
    .stroke(PALETTE.amberSoft);
  doc.restore();
}

function safeText(
  doc: PDFKit.PDFDocument,
  value: string,
  x: number,
  y: number,
  options?: PDFKit.Mixins.TextOptions,
) {
  const prevBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.text(value, x, y, options);
  doc.page.margins.bottom = prevBottom;
}

function drawSectionHeading(doc: PDFKit.PDFDocument, title: string, subtitle?: string) {
  const margin = doc.page.margins.left;
  const width = doc.page.width - margin * 2;
  const y = doc.y;
  doc.rect(margin, y, 4, subtitle ? 24 : 15).fill(PALETTE.coffee);
  doc
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .fillColor(PALETTE.navy)
    .text(title, margin + 10, y + 1, { width: width - 10 });
  if (subtitle) {
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(PALETTE.muted)
      .text(subtitle, margin + 10, y + 14, { width: width - 10 });
    doc.y = y + 29;
  } else {
    doc.y = y + 20;
  }
}

function ensureSpace(doc: PDFKit.PDFDocument, needed: number) {
  const bottomLimit = doc.page.height - doc.page.margins.bottom - 28;
  if (doc.y + needed > bottomLimit) {
    doc.addPage();
  }
}

function drawKpiCards(doc: PDFKit.PDFDocument, data: ExecutiveReportOverview) {
  const margin = doc.page.margins.left;
  const contentW = doc.page.width - margin * 2;
  const gap = 8;
  const cols = 3;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const cardH = 54;

  const cards = [
    {
      label: 'VENTAS BRUTAS',
      value: fmtMoney(data.kpis.grossSalesCents),
      delta: data.kpis.comparison.grossSalesCents.changePercent,
      sub: `Netas: ${fmtMoney(data.kpis.netSalesCents)}`,
    },
    {
      label: 'TICKETS PAGADOS',
      value: fmtInt(data.kpis.ticketCount),
      delta: data.kpis.comparison.ticketCount.changePercent,
      sub: `Unidades: ${fmtInt(data.kpis.unitsSold)}`,
    },
    {
      label: 'TICKET PROMEDIO',
      value: fmtMoney(data.kpis.averageTicketCents),
      delta: data.kpis.comparison.averageTicketCents.changePercent,
      sub: `Reembolsos: ${fmtMoney(data.kpis.refundsCents)}`,
    },
    {
      label: 'EFECTIVO VS TARJETA',
      value: `${data.paymentMix.cashSharePercent}% / ${data.paymentMix.stripeSharePercent}%`,
      delta: null,
      sub: `${fmtMoney(data.paymentMix.cashCents)} · ${fmtMoney(data.paymentMix.stripeCents)}`,
    },
    {
      label: 'TIEMPO PREP. PROMEDIO',
      value: fmtPrep(data.kpis.avgPrepSeconds),
      delta: null,
      sub: 'Pago confirmado a Listo',
    },
    {
      label: 'ABANDONO / EXPIRADAS',
      value: `${data.kpis.abandonedRatePercent}%`,
      delta: null,
      sub: `${data.kpis.expiredOrdersCount} de ${data.kpis.totalOrdersCount} órdenes`,
    },
  ];

  const startY = doc.y;
  cards.forEach((card, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (cardW + gap);
    const y = startY + row * (cardH + gap);

    doc.save();
    doc.roundedRect(x, y, cardW, cardH, 6).fillAndStroke(PALETTE.surface, PALETTE.border);
    doc.rect(x, y, cardW, 3).fill(index < 3 ? PALETTE.coffee : PALETTE.blue);

    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(card.label, x + 9, y + 9, { width: cardW - 18 });

    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(PALETTE.navy)
      .text(card.value, x + 9, y + 20, { width: cardW - 18 });

    if (card.delta !== null) {
      const positive = !card.delta.startsWith('-');
      const badgeText = `${positive ? '+' : ''}${card.delta}%`;
      const badgeW = 44;
      const badgeX = x + cardW - badgeW - 8;
      doc
        .roundedRect(badgeX, y + 8, badgeW, 13, 3)
        .fill(positive ? PALETTE.greenSoft : PALETTE.redSoft);
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor(positive ? PALETTE.green : PALETTE.red)
        .text(badgeText, badgeX, y + 11, { width: badgeW, align: 'center' });
    }

    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(PALETTE.slate)
      .text(card.sub, x + 9, y + 38, { width: cardW - 18, lineBreak: false });
    doc.restore();
  });

  doc.y = startY + 2 * (cardH + gap) + 6;
}

function drawSeriesChart(doc: PDFKit.PDFDocument, data: ExecutiveReportOverview) {
  const buckets = data.series.buckets;
  if (buckets.length === 0) return;

  const margin = doc.page.margins.left;
  const boxW = doc.page.width - margin * 2;
  const boxH = 155;
  ensureSpace(doc, boxH + 35);

  drawSectionHeading(
    doc,
    `Evolución de Ventas (${data.series.granularity === 'hour' ? 'Por Hora' : 'Por Día'})`,
    data.filters.compare
      ? 'Línea sólida: Periodo actual  |  Línea punteada: Periodo anterior'
      : 'Importe bruto (MXN) por intervalo',
  );

  const boxY = doc.y;
  doc.save();
  doc.roundedRect(margin, boxY, boxW, boxH, 6).fillAndStroke(PALETTE.white, PALETTE.border);

  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotX = margin + padL;
  const plotY = boxY + padT;
  const plotW = boxW - padL - padR;
  const plotH = boxH - padT - padB;

  const currentVals = buckets.map((b) => Number(b.totalCents) / 100);
  const prevVals = buckets.map((b) =>
    b.previousTotalCents !== null ? Number(b.previousTotalCents) / 100 : 0,
  );
  const maxVal = Math.max(1, ...currentVals, ...(data.filters.compare ? prevVals : [0]));

  // Gridlines + Y labels (4 ticks)
  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const gy = plotY + plotH - ratio * plotH;
    const tickVal = maxVal * ratio;
    doc
      .moveTo(plotX, gy)
      .lineTo(plotX + plotW, gy)
      .lineWidth(0.5)
      .strokeColor('#E2E8F0')
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(fmtMoney(tickVal), margin + 4, gy - 4, { width: padL - 8, align: 'right' });
  }

  const xAt = (idx: number) =>
    buckets.length === 1 ? plotX + plotW / 2 : plotX + (idx / (buckets.length - 1)) * plotW;
  const yAt = (val: number) => plotY + plotH - (val / maxVal) * plotH;

  // Previous period dashed line
  if (data.filters.compare && prevVals.some((v) => v > 0)) {
    doc.save();
    doc.dash(3, { space: 3 }).lineWidth(1.2).strokeColor('#94A3B8');
    prevVals.forEach((v, idx) => {
      if (idx === 0) doc.moveTo(xAt(idx), yAt(v));
      else doc.lineTo(xAt(idx), yAt(v));
    });
    doc.stroke().undash();
    doc.restore();
  }

  // Soft shaded area under current line
  if (buckets.length > 1) {
    doc.save();
    doc.moveTo(xAt(0), plotY + plotH);
    currentVals.forEach((v, idx) => doc.lineTo(xAt(idx), yAt(v)));
    doc.lineTo(xAt(buckets.length - 1), plotY + plotH).closePath();
    doc.fillOpacity(0.14).fill(PALETTE.blue);
    doc.restore();
  }

  // Current period line
  doc.save();
  doc.lineWidth(2).strokeColor(PALETTE.blue);
  currentVals.forEach((v, idx) => {
    if (idx === 0) doc.moveTo(xAt(idx), yAt(v));
    else doc.lineTo(xAt(idx), yAt(v));
  });
  doc.stroke();

  // Points (if <= 31 buckets)
  if (buckets.length <= 31) {
    currentVals.forEach((v, idx) => {
      doc.circle(xAt(idx), yAt(v), 2.3).fill(PALETTE.navy);
    });
  }
  doc.restore();

  // X-axis labels (max 7 evenly spaced)
  const labelCount = Math.min(7, buckets.length);
  for (let i = 0; i < labelCount; i++) {
    const idx = labelCount === 1 ? 0 : Math.round((i / (labelCount - 1)) * (buckets.length - 1));
    const b = buckets[idx]!;
    const raw =
      data.series.granularity === 'hour' ? b.localStart.slice(11, 16) : b.localStart.slice(5, 10);
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(raw, xAt(idx) - 20, plotY + plotH + 6, { width: 40, align: 'center' });
  }

  doc.restore();
  doc.y = boxY + boxH + 12;
}

function drawMixAndTopProductsCharts(doc: PDFKit.PDFDocument, data: ExecutiveReportOverview) {
  const margin = doc.page.margins.left;
  const contentW = doc.page.width - margin * 2;
  const boxH = 148;
  ensureSpace(doc, boxH + 30);

  const startY = doc.y;
  const gap = 10;
  const leftW = contentW * 0.44;
  const rightW = contentW - leftW - gap;

  // Panel izquierdo: Mix de Pago + Canal de Venta
  doc.save();
  doc.roundedRect(margin, startY, leftW, boxH, 6).fillAndStroke(PALETTE.white, PALETTE.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(PALETTE.navy)
    .text('Mezcla de Pago y Canal', margin + 10, startY + 10);

  const drawStackedBar = (
    y: number,
    title: string,
    leftLabel: string,
    leftPct: number,
    leftColor: string,
    rightLabel: string,
    rightPct: number,
    rightColor: string,
  ) => {
    const barX = margin + 10;
    const barW = leftW - 20;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PALETTE.slate).text(title, barX, y);
    const barY = y + 12;
    const w1 = Math.max(0, Math.min(barW, (leftPct / 100) * barW));
    doc.roundedRect(barX, barY, barW, 12, 3).fill('#E2E8F0');
    if (w1 > 0) doc.rect(barX, barY, w1, 12).fill(leftColor);
    if (rightPct > 0) doc.rect(barX + w1, barY, Math.max(0, barW - w1), 12).fill(rightColor);

    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(PALETTE.navy)
      .text(`${leftLabel}: ${leftPct.toFixed(1)}%`, barX, barY + 16, { width: barW / 2 });
    doc.text(`${rightLabel}: ${rightPct.toFixed(1)}%`, barX + barW / 2, barY + 16, {
      width: barW / 2,
      align: 'right',
    });
  };

  drawStackedBar(
    startY + 30,
    'Método de Pago',
    'Efectivo',
    Number(data.paymentMix.cashSharePercent),
    PALETTE.coffee,
    'Tarjeta',
    Number(data.paymentMix.stripeSharePercent),
    PALETTE.blue,
  );

  drawStackedBar(
    startY + 86,
    'Canal de Venta',
    'Caja POS',
    Number(data.sourceMix.cashierSharePercent),
    PALETTE.teal,
    'App Móvil',
    Number(data.sourceMix.mobileSharePercent),
    PALETTE.amber,
  );
  doc.restore();

  // Panel derecho: Top 6 Productos (barras horizontales)
  const rightX = margin + leftW + gap;
  doc.save();
  doc.roundedRect(rightX, startY, rightW, boxH, 6).fillAndStroke(PALETTE.white, PALETTE.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(PALETTE.navy)
    .text('Top Productos por Importe', rightX + 10, startY + 10);

  const top = data.topProducts.slice(0, 6);
  const maxProd = Math.max(1, ...top.map((p) => Number(p.totalCents)));
  if (top.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(PALETTE.muted)
      .text('Sin ventas de productos en el periodo.', rightX + 10, startY + 40);
  } else {
    top.forEach((p, idx) => {
      const rowY = startY + 28 + idx * 19;
      const barAreaX = rightX + 10;
      const barMaxW = rightW - 76;
      const barW = Math.max(4, (Number(p.totalCents) / maxProd) * barMaxW);
      doc
        .font('Helvetica')
        .fontSize(7.2)
        .fillColor(PALETTE.navy)
        .text(p.name.slice(0, 28), barAreaX, rowY, { width: barMaxW, lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .fillColor(PALETTE.coffee)
        .text(fmtMoney(p.totalCents), rightX + rightW - 64, rowY, {
          width: 54,
          align: 'right',
        });
      doc.roundedRect(barAreaX, rowY + 10, barMaxW, 5, 2).fill('#F1F5F9');
      doc
        .roundedRect(barAreaX, rowY + 10, barW, 5, 2)
        .fill(idx === 0 ? PALETTE.coffee : PALETTE.blue);
    });
  }
  doc.restore();

  doc.y = startY + boxH + 12;
}

type TableColumn = {
  header: string;
  ratio: number;
  align?: 'left' | 'right' | 'center';
};

function drawPaginatedTable(
  doc: PDFKit.PDFDocument,
  title: string,
  subtitle: string | undefined,
  columns: TableColumn[],
  rows: string[][],
  totalsRow?: string[],
) {
  const margin = doc.page.margins.left;
  const contentW = doc.page.width - margin * 2;
  const bottomLimit = doc.page.height - doc.page.margins.bottom - 30;
  const colWidths = columns.map((c) => c.ratio * contentW);

  ensureSpace(doc, 72);
  drawSectionHeading(doc, title, subtitle);

  const drawHeader = () => {
    const y = doc.y;
    doc.rect(margin, y, contentW, 19).fill(PALETTE.navyLight);
    let x = margin;
    columns.forEach((col, i) => {
      safeText(
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PALETTE.white),
        col.header,
        x + 4,
        y + 6,
        {
          width: colWidths[i]! - 8,
          align: col.align ?? 'left',
          lineBreak: false,
        },
      );
      x += colWidths[i]!;
    });
    doc.y = y + 19;
  };

  drawHeader();

  if (rows.length === 0) {
    const y = doc.y;
    doc.rect(margin, y, contentW, 20).fillAndStroke(PALETTE.surface, PALETTE.border);
    safeText(
      doc.font('Helvetica-Oblique').fontSize(8).fillColor(PALETTE.muted),
      'Sin registros para los filtros seleccionados.',
      margin + 8,
      y + 6,
      { lineBreak: false },
    );
    doc.y = y + 28;
    return;
  }

  rows.forEach((row, rowIdx) => {
    const rowHeight = 16;
    if (doc.y + rowHeight > bottomLimit) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    if (rowIdx % 2 === 1) {
      doc.rect(margin, y, contentW, rowHeight).fill(PALETTE.surface);
    }
    doc
      .moveTo(margin, y + rowHeight)
      .lineTo(margin + contentW, y + rowHeight)
      .lineWidth(0.3)
      .strokeColor('#E2E8F0')
      .stroke();

    let x = margin;
    columns.forEach((col, i) => {
      const text = (row[i] ?? '').slice(0, 65);
      safeText(doc.font('Helvetica').fontSize(7.3).fillColor(PALETTE.navy), text, x + 4, y + 4.5, {
        width: colWidths[i]! - 8,
        align: col.align ?? 'left',
        lineBreak: false,
        ellipsis: true,
      });
      x += colWidths[i]!;
    });
    doc.y = y + rowHeight;
  });

  if (totalsRow) {
    if (doc.y + 20 > bottomLimit) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    doc.rect(margin, y, contentW, 19).fill(PALETTE.amberSoft);
    let x = margin;
    columns.forEach((col, i) => {
      safeText(
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PALETTE.navy),
        totalsRow[i] ?? '',
        x + 4,
        y + 5.5,
        {
          width: colWidths[i]! - 8,
          align: col.align ?? 'left',
          lineBreak: false,
        },
      );
      x += colWidths[i]!;
    });
    doc.y = y + 26;
  } else {
    doc.y += 10;
  }
}

export async function buildExecutiveReportPdf(
  data: ExecutiveReportOverview,
  options: { sections: ReportSection[]; title: string; actorName: string },
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      bufferPages: true,
      info: {
        Title: options.title,
        Author: "Coffee's POS",
        Subject: 'Reporte Administrativo Ejecutivo',
        CreationDate: new Date(data.generatedAt),
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const include = new Set<ReportSection>(options.sections);
    const margin = doc.page.margins.left;
    const contentW = doc.page.width - margin * 2;

    // ── Encabezado Corporativo Portada (Página 1) ───────────────────────────
    doc.rect(0, 0, doc.page.width, 76).fill(PALETTE.navy);
    doc.rect(0, 76, doc.page.width, 4).fill(PALETTE.coffee);
    drawCoffeeEmblem(doc, margin, 22);

    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(PALETTE.amberSoft)
      .text("COFFEE'S POS  ·  SISTEMA ADMINISTRATIVO", margin + 32, 20);
    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor(PALETTE.white)
      .text(options.title, margin + 32, 34, { width: contentW - 140 });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#CBD5E1')
      .text(`Generado:\n${fmtDateTime(data.generatedAt)}`, doc.page.width - margin - 115, 24, {
        width: 115,
        align: 'right',
      });

    doc.y = 92;

    // ── Tarjeta de Metadatos y Filtros Aplicados ────────────────────────────
    const metaY = doc.y;
    const metaH = 44;
    doc
      .roundedRect(margin, metaY, contentW, metaH, 5)
      .fillAndStroke(PALETTE.surface, PALETTE.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(PALETTE.slate)
      .text('Periodo:', margin + 10, metaY + 8)
      .font('Helvetica')
      .fillColor(PALETTE.navy)
      .text(
        `${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})`,
        margin + 52,
        metaY + 8,
      );

    const filterLine = [
      `Método: ${methodLabel(data.filters.method)}`,
      `Canal: ${sourceLabel(data.filters.source)}`,
      `Categoría: ${data.filters.categoryName ?? 'Todas'}`,
      `Cajero: ${data.filters.cashierName ?? 'Todos'}`,
    ].join('   |   ');
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(PALETTE.slate)
      .text('Filtros:', margin + 10, metaY + 23)
      .font('Helvetica')
      .fillColor(PALETTE.navy)
      .text(filterLine, margin + 52, metaY + 23, { width: contentW - 62, lineBreak: false });

    doc.y = metaY + metaH + 12;

    // ── Sección: Resumen Ejecutivo + Gráficas ───────────────────────────────
    if (include.has('resumen')) {
      drawKpiCards(doc, data);
    }

    if (include.has('serie')) {
      drawSeriesChart(doc, data);
    }

    if (include.has('resumen') || include.has('productos')) {
      drawMixAndTopProductsCharts(doc, data);
    }

    // ── Sección: Participación por Categorías ───────────────────────────────
    if (include.has('categorias')) {
      drawPaginatedTable(
        doc,
        'Participación por Categorías',
        'Desglose de importe y unidades por categoría activa',
        [
          { header: 'Categoría', ratio: 0.42 },
          { header: 'Tickets', ratio: 0.14, align: 'right' },
          { header: 'Unidades', ratio: 0.14, align: 'right' },
          { header: 'Importe (MXN)', ratio: 0.18, align: 'right' },
          { header: '% Part.', ratio: 0.12, align: 'right' },
        ],
        data.categoryParticipation.map((c) => [
          c.name,
          fmtInt(c.ticketCount),
          fmtInt(c.unitsSold),
          fmtMoney(c.totalCents),
          `${c.sharePercent}%`,
        ]),
      );
    }

    // ── Sección: Productos Más Vendidos ─────────────────────────────────────
    if (include.has('productos')) {
      drawPaginatedTable(
        doc,
        'Ranking de Productos',
        'Productos con mayor contribución al periodo filtrado',
        [
          { header: '#', ratio: 0.06, align: 'center' },
          { header: 'Producto', ratio: 0.36 },
          { header: 'Categoría', ratio: 0.22 },
          { header: 'Unidades', ratio: 0.12, align: 'right' },
          { header: 'Importe (MXN)', ratio: 0.14, align: 'right' },
          { header: '% Part.', ratio: 0.1, align: 'right' },
        ],
        data.topProducts
          .slice(0, 20)
          .map((p, idx) => [
            String(idx + 1),
            p.name,
            p.categoryName,
            fmtInt(p.unitsSold),
            fmtMoney(p.totalCents),
            `${p.sharePercent}%`,
          ]),
      );
    }

    // ── Sección: Cajeros y Cortes de Caja ───────────────────────────────────
    if (include.has('caja')) {
      drawPaginatedTable(
        doc,
        'Rendimiento por Cajero / Canal',
        'Ventas cobradas y ticket promedio por responsable',
        [
          { header: 'Cajero / Origen', ratio: 0.32 },
          { header: 'Tickets', ratio: 0.12, align: 'right' },
          { header: 'Efectivo', ratio: 0.16, align: 'right' },
          { header: 'Tarjeta', ratio: 0.16, align: 'right' },
          { header: 'Total', ratio: 0.14, align: 'right' },
          { header: '% Part.', ratio: 0.1, align: 'right' },
        ],
        data.cashierPerformance.map((c) => [
          c.cashierName,
          fmtInt(c.ticketCount),
          fmtMoney(c.cashCents),
          fmtMoney(c.stripeCents),
          fmtMoney(c.totalCents),
          `${c.sharePercent}%`,
        ]),
      );

      if (data.cashSessions.length > 0) {
        drawPaginatedTable(
          doc,
          'Auditoría de Cortes de Caja',
          'Sesiones de caja abiertas o cerradas en el periodo',
          [
            { header: 'Cajero', ratio: 0.24 },
            { header: 'Apertura', ratio: 0.18 },
            { header: 'Cierre', ratio: 0.18 },
            { header: 'Esperado', ratio: 0.14, align: 'right' },
            { header: 'Contado', ratio: 0.14, align: 'right' },
            { header: 'Diferencia', ratio: 0.12, align: 'right' },
          ],
          data.cashSessions
            .slice(0, 30)
            .map((s) => [
              s.employeeName,
              fmtDateTime(s.openedAt),
              s.closedAt ? fmtDateTime(s.closedAt) : 'Abierta',
              fmtMoney(s.expectedCashCents),
              fmtMoney(s.countedCashCents),
              fmtMoney(s.differenceCents),
            ]),
        );
      }
    }

    // ── Sección: Detalle de Ventas ──────────────────────────────────────────
    if (include.has('ventas')) {
      drawPaginatedTable(
        doc,
        'Detalle de Ventas Registradas',
        `Mostrando ${Math.min(data.recentSales.length, 150)} de ${data.recentSales.length} ventas del periodo`,
        [
          { header: 'Venta', ratio: 0.14 },
          { header: 'Fecha Local', ratio: 0.16 },
          { header: 'Método', ratio: 0.1 },
          { header: 'Canal', ratio: 0.1 },
          { header: 'Artículos', ratio: 0.36 },
          { header: 'Importe', ratio: 0.14, align: 'right' },
        ],
        data.recentSales
          .slice(0, 150)
          .map((s) => [
            s.saleNumber,
            s.soldAtLocal,
            methodLabel(s.method),
            sourceLabel(s.source),
            s.ticketItems || 'Sin detalle',
            fmtMoney(s.totalCents),
          ]),
        [
          'TOTAL',
          `${fmtInt(data.kpis.ticketCount)} tickets`,
          '',
          '',
          `${fmtInt(data.kpis.unitsSold)} unidades`,
          fmtMoney(data.kpis.grossSalesCents),
        ],
      );
    }

    // ── Bloque de Firmas al final del documento ─────────────────────────────
    ensureSpace(doc, 74);
    const sigY = doc.y + 18;
    const sigW = (contentW - 40) / 3;
    const labels = ['Elaboró (Administración)', 'Revisó (Gerencia)', 'Vo. Bo. (Dirección)'];
    labels.forEach((lbl, idx) => {
      const sx = margin + idx * (sigW + 20);
      doc
        .moveTo(sx, sigY + 26)
        .lineTo(sx + sigW, sigY + 26)
        .lineWidth(0.7)
        .strokeColor(PALETTE.slate)
        .stroke();
      safeText(doc.font('Helvetica').fontSize(7.5).fillColor(PALETTE.muted), lbl, sx, sigY + 31, {
        width: sigW,
        align: 'center',
        lineBreak: false,
      });
    });

    // ── Pie de página en todas las páginas ──────────────────────────────────
    const pageRange = doc.bufferedPageRange();
    for (let i = 0; i < pageRange.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 26;
      doc
        .moveTo(margin, footerY - 6)
        .lineTo(doc.page.width - margin, footerY - 6)
        .lineWidth(0.5)
        .strokeColor(PALETTE.border)
        .stroke();
      safeText(
        doc.font('Helvetica').fontSize(7).fillColor(PALETTE.muted),
        `COFFEE'S POS · Reporte Administrativo Confidencial · Emitido por ${options.actorName}`,
        margin,
        footerY,
        { width: contentW - 80, lineBreak: false },
      );
      safeText(
        doc.font('Helvetica').fontSize(7).fillColor(PALETTE.muted),
        `Página ${i + 1} de ${pageRange.count}`,
        doc.page.width - margin - 80,
        footerY,
        { width: 80, align: 'right', lineBreak: false },
      );
    }

    doc.end();
  });
}

import type { CustomersReportData, OrdersReportData } from './reports.xlsx.js';

function createStyledPdf(
  title: string,
  subtitle: string,
  actorName: string,
  generatedAt: string,
  buildBody: (doc: PDFKit.PDFDocument) => void,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      bufferPages: true,
      info: {
        Title: title,
        Author: "Coffee's POS",
        Subject: 'Reporte Administrativo',
        CreationDate: new Date(generatedAt),
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const margin = doc.page.margins.left;
    const contentW = doc.page.width - margin * 2;
    doc.rect(0, 0, doc.page.width, 72).fill(PALETTE.navy);
    doc.rect(0, 72, doc.page.width, 3).fill(PALETTE.blue);
    drawCoffeeEmblem(doc, margin, 20);
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#93C5FD')
      .text("COFFEE'S POS  ·  REPORTE ADMINISTRATIVO", margin + 32, 18);
    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .fillColor(PALETTE.white)
      .text(title, margin + 32, 31, { width: contentW - 140 });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#CBD5E1')
      .text(`Generado:\n${fmtDateTime(generatedAt)}`, doc.page.width - margin - 115, 22, {
        width: 115,
        align: 'right',
      });

    doc.y = 86;
    doc.font('Helvetica').fontSize(8).fillColor(PALETTE.slate).text(subtitle, margin, doc.y);
    doc.y += 12;

    buildBody(doc);

    const pageRange = doc.bufferedPageRange();
    for (let i = 0; i < pageRange.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 26;
      doc
        .moveTo(margin, footerY - 6)
        .lineTo(doc.page.width - margin, footerY - 6)
        .lineWidth(0.5)
        .strokeColor(PALETTE.border)
        .stroke();
      safeText(
        doc.font('Helvetica').fontSize(7).fillColor(PALETTE.muted),
        `COFFEE'S POS · Emitido por ${actorName}`,
        margin,
        footerY,
        { width: contentW - 80, lineBreak: false },
      );
      safeText(
        doc.font('Helvetica').fontSize(7).fillColor(PALETTE.muted),
        `Página ${i + 1} de ${pageRange.count}`,
        doc.page.width - margin - 80,
        footerY,
        { width: 80, align: 'right', lineBreak: false },
      );
    }
    doc.end();
  });
}

function drawSimpleKpiStrip(
  doc: PDFKit.PDFDocument,
  cards: Array<{ label: string; value: string; sub: string }>,
) {
  const margin = doc.page.margins.left;
  const contentW = doc.page.width - margin * 2;
  const gap = 8;
  const cols = Math.min(4, cards.length);
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const cardH = 48;
  const startY = doc.y;
  cards.forEach((c, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = margin + col * (cardW + gap);
    const y = startY + row * (cardH + gap);
    doc.roundedRect(x, y, cardW, cardH, 5).fillAndStroke(PALETTE.surface, PALETTE.border);
    doc.rect(x, y, cardW, 2.5).fill(PALETTE.blue);
    doc
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor(PALETTE.muted)
      .text(c.label, x + 8, y + 7, { width: cardW - 16 });
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(PALETTE.navy)
      .text(c.value, x + 8, y + 17, { width: cardW - 16 });
    doc
      .font('Helvetica')
      .fontSize(6.8)
      .fillColor(PALETTE.slate)
      .text(c.sub, x + 8, y + 34, { width: cardW - 16, lineBreak: false });
  });
  const rows = Math.ceil(cards.length / cols);
  doc.y = startY + rows * (cardH + gap) + 8;
}

export function buildCustomersReportPdf(
  data: CustomersReportData,
  actorName: string,
): Promise<Buffer> {
  const sub = `Periodo: ${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})`;
  return createStyledPdf(
    'Reporte de Clientes y Consumo',
    sub,
    actorName,
    data.generatedAt,
    (doc) => {
      drawSimpleKpiStrip(doc, [
        {
          label: 'CLIENTES ACTIVOS',
          value: fmtInt(data.summary.activeCustomersInPeriod),
          sub: `Total base: ${fmtInt(data.summary.totalRegisteredCustomers)}`,
        },
        {
          label: 'NUEVOS REGISTROS',
          value: fmtInt(data.summary.newCustomersInPeriod),
          sub: 'Altas en el periodo',
        },
        {
          label: 'CLIENTES RECURRENTES',
          value: fmtInt(data.summary.repeatCustomersInPeriod),
          sub: `Recompra: ${data.summary.repeatRatePercent}%`,
        },
        {
          label: 'CONSUMO REGISTRADOS',
          value: fmtMoney(data.summary.registeredTotalCents),
          sub: `${fmtInt(data.summary.registeredOrdersCount)} órdenes`,
        },
      ]);

      drawPaginatedTable(
        doc,
        'Ranking de Consumo por Cliente',
        'Clientes ordenados por importe total en el periodo',
        [
          { header: '#', ratio: 0.05, align: 'center' },
          { header: 'Cliente', ratio: 0.28 },
          { header: 'No. Cliente', ratio: 0.13 },
          { header: 'Tipo', ratio: 0.11 },
          { header: 'Órdenes', ratio: 0.09, align: 'right' },
          { header: 'Unidades', ratio: 0.09, align: 'right' },
          { header: 'Total (MXN)', ratio: 0.14, align: 'right' },
          { header: 'Método', ratio: 0.11 },
        ],
        data.ranking
          .slice(0, 120)
          .map((c, idx) => [
            String(idx + 1),
            c.customerName,
            c.customerNumber ?? '—',
            c.customerType === 'registered' ? 'Registrado' : 'Invitado',
            fmtInt(c.ordersCount),
            fmtInt(c.unitsSold),
            fmtMoney(c.totalCents),
            c.preferredMethod,
          ]),
      );
    },
  );
}

export function buildOrdersReportPdf(data: OrdersReportData, actorName: string): Promise<Buffer> {
  const sub = `Periodo: ${fmtDateTime(data.period.from)} al ${fmtDateTime(data.period.to)} (${TIME_ZONE})`;
  return createStyledPdf(
    'Reporte de Pedidos y Tiempos',
    sub,
    actorName,
    data.generatedAt,
    (doc) => {
      drawSimpleKpiStrip(doc, [
        {
          label: 'TOTAL PEDIDOS',
          value: fmtInt(data.summary.totalOrders),
          sub: `Listos: ${fmtInt(data.summary.readyCount)}`,
        },
        {
          label: 'EN PREPARACIÓN',
          value: fmtInt(data.summary.prepCount),
          sub: `Pendientes: ${fmtInt(data.summary.pendingCount)}`,
        },
        { label: 'EXPIRADOS', value: fmtInt(data.summary.expiredCount), sub: 'Órdenes no pagadas' },
        {
          label: 'IMPORTE TOTAL',
          value: fmtMoney(data.summary.totalCents),
          sub: `Prep. prom: ${fmtPrep(data.summary.avgPrepSeconds)}`,
        },
      ]);

      drawPaginatedTable(
        doc,
        'Listado de Pedidos del Periodo',
        `Mostrando ${Math.min(data.rows.length, 150)} de ${data.rows.length} pedidos`,
        [
          { header: 'Folio', ratio: 0.13 },
          { header: 'Creación', ratio: 0.17 },
          { header: 'Estado', ratio: 0.16 },
          { header: 'Canal', ratio: 0.1 },
          { header: 'Método', ratio: 0.1 },
          { header: 'Cliente', ratio: 0.18 },
          { header: 'Importe', ratio: 0.16, align: 'right' },
        ],
        data.rows
          .slice(0, 150)
          .map((o) => [
            o.folio,
            o.createdAtLocal,
            o.status,
            o.source === 'MOBILE' ? 'Móvil' : 'Caja',
            o.paymentMethod === 'CASH' ? 'Efectivo' : 'Tarjeta',
            o.customerName,
            fmtMoney(o.totalCents),
          ]),
      );
    },
  );
}

export function buildCashReportPdf(
  sessions: ExecutiveReportOverview['cashSessions'],
  period: { from: string; to: string },
  generatedAt: string,
  actorName: string,
): Promise<Buffer> {
  const sub = `Periodo: ${fmtDateTime(period.from)} al ${fmtDateTime(period.to)} (${TIME_ZONE})`;
  return createStyledPdf('Reporte de Cortes de Caja', sub, actorName, generatedAt, (doc) => {
    const closedCount = sessions.filter((s) => s.closedAt !== null).length;
    const withDiff = sessions.filter(
      (s) => s.differenceCents !== null && Number(s.differenceCents) !== 0,
    ).length;
    drawSimpleKpiStrip(doc, [
      {
        label: 'SESIONES EN PERIODO',
        value: fmtInt(sessions.length),
        sub: `Cerradas: ${closedCount}`,
      },
      { label: 'ABIERTAS', value: fmtInt(sessions.length - closedCount), sub: 'En turno actual' },
      { label: 'CON DIFERENCIA', value: fmtInt(withDiff), sub: 'Faltante o sobrante' },
    ]);

    drawPaginatedTable(
      doc,
      'Detalle de Sesiones y Cortes de Caja',
      'Auditoría de fondo inicial, efectivo esperado, contado y diferencias',
      [
        { header: 'Cajero', ratio: 0.24 },
        { header: 'Apertura', ratio: 0.18 },
        { header: 'Cierre', ratio: 0.18 },
        { header: 'Esperado', ratio: 0.13, align: 'right' },
        { header: 'Contado', ratio: 0.13, align: 'right' },
        { header: 'Diferencia', ratio: 0.14, align: 'right' },
      ],
      sessions.map((s) => [
        s.employeeName,
        fmtDateTime(s.openedAt),
        s.closedAt ? fmtDateTime(s.closedAt) : 'Abierta',
        fmtMoney(s.expectedCashCents),
        fmtMoney(s.countedCashCents),
        fmtMoney(s.differenceCents),
      ]),
    );
  });
}
