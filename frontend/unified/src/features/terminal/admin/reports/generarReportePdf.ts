import jsPDF from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import {
  formatearFechaHora,
  formatearMonedaMXN,
  formatearNumero,
  type ColumnaDefinicion,
  type FilaEnriquecida,
  type GrupoDetalle,
  type IndicadorReporte,
  type OpcionesPdf,
  type SliceGrafica,
  type TipoReporte,
} from './reportesConfig';

export function renderPieToDataUrl(slices: SliceGrafica[]): string | null {
  if (slices.length === 0) return null;
  const size = 420;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.22;
  const total = slices.reduce((acc, s) => acc + s.valor, 0);
  if (total <= 0) return null;

  let startAngle = -Math.PI / 2;
  if (slices.length === 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, Math.PI * 2, 0, true);
    ctx.closePath();
    ctx.fillStyle = slices[0]!.color;
    ctx.fill();
  } else {
    for (const slice of slices) {
      const angle = (slice.valor / total) * Math.PI * 2;
      const endAngle = startAngle + angle;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startAngle, endAngle);
      ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = slice.color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.stroke();
      startAngle = endAngle;
    }
  }
  return canvas.toDataURL('image/png');
}

export interface ParametrosPdfAvanzado {
  tipoReporte: TipoReporte;
  reporteLabel: string;
  fileSlug: string;
  graficaLabel: string;
  usuarioNombre: string;
  filtrosAgrupados: Array<{ grupo: string; items: string[] }>;
  resumenConfiguracion: string;
  comparacionTexto?: string;
  indicadores: Array<
    IndicadorReporte & {
      anteriorTexto?: string;
      variacionTexto?: string;
      delta?: number;
    }
  >;
  slices: SliceGrafica[];
  mostrarMontoEnDesglose: boolean;
  columnas: ColumnaDefinicion[];
  filasPlanas: FilaEnriquecida[];
  gruposDetalle: GrupoDetalle[];
  totales?: string[];
  opcionesPdf: OpcionesPdf;
}

function formatCell(row: FilaEnriquecida, col: ColumnaDefinicion): string {
  if (col.format) return col.format(row);
  const raw = col.getRaw(row);
  return raw === null || raw === undefined ? '—' : String(raw);
}

function drawCoffeeIcon(doc: jsPDF, x: number, y: number) {
  // Taza minimalista azul (como la versión de referencia)
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(x, y + 6, 17, 14, 3, 3, 'F');
  doc.setDrawColor(37, 99, 235);
  doc.setLineWidth(1.8);
  doc.circle(x + 18.5, y + 13, 3.5, 'S');
  // Vapor
  doc.setDrawColor(219, 234, 254);
  doc.setLineWidth(1.2);
  doc.line(x + 4.5, y + 3, x + 4.5, y);
  doc.line(x + 8.5, y + 4, x + 8.5, y - 1);
  doc.line(x + 12.5, y + 3, x + 12.5, y);
}

function drawSectionHeading(
  doc: jsPDF,
  x: number,
  y: number,
  title: string,
  subtitle?: string,
): number {
  doc.setFillColor(30, 41, 59);
  doc.rect(x, y, 3.5, subtitle ? 22 : 14, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, x + 9, y + 10);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle, x + 9, y + 21);
    return y + 29;
  }
  return y + 20;
}

function toLocalDayKey(iso: unknown): string {
  if (!iso) return '';
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function ensurePdfSpace(doc: jsPDF, cursorY: number, needed: number, pageHeight: number): number {
  if (cursorY + needed > pageHeight - 40) {
    doc.addPage();
    return 38;
  }
  return cursorY;
}

function drawAreaLineChartPdf(
  doc: jsPDF,
  marginX: number,
  contentW: number,
  cursorY: number,
  pageHeight: number,
  title: string,
  subtitle: string,
  points: Array<{ label: string; value: number }>,
  isCurrency: boolean,
): number {
  if (points.length === 0) return cursorY;
  const boxH = 148;
  let y = ensurePdfSpace(doc, cursorY, boxH + 38, pageHeight);
  y = drawSectionHeading(doc, marginX, y, title, subtitle);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentW, boxH, 5, 5, 'FD');

  const padL = 52;
  const padR = 16;
  const padT = 14;
  const padB = 24;
  const plotX = marginX + padL;
  const plotY = y + padT;
  const plotW = contentW - padL - padR;
  const plotH = boxH - padT - padB;

  const maxVal = Math.max(1, ...points.map((p) => p.value));

  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const gy = plotY + plotH - ratio * plotH;
    const tick = maxVal * ratio;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    const lbl = isCurrency ? formatearMonedaMXN(tick) : formatearNumero(Math.round(tick));
    doc.text(lbl, plotX - 5, gy + 2.5, { align: 'right' });
  }

  const xAt = (idx: number) =>
    points.length === 1 ? plotX + plotW / 2 : plotX + (idx / (points.length - 1)) * plotW;
  const yAt = (val: number) => plotY + plotH - (val / maxVal) * plotH;

  // Línea principal
  doc.setDrawColor(37, 99, 235);
  doc.setLineWidth(1.8);
  for (let i = 0; i < points.length - 1; i++) {
    doc.line(xAt(i), yAt(points[i]!.value), xAt(i + 1), yAt(points[i + 1]!.value));
  }
  if (points.length <= 35) {
    doc.setFillColor(15, 23, 42);
    points.forEach((p, i) => {
      doc.circle(xAt(i), yAt(p.value), 2.1, 'F');
    });
  }

  const lblCount = Math.min(7, points.length);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  for (let i = 0; i < lblCount; i++) {
    const idx = lblCount === 1 ? 0 : Math.round((i / (lblCount - 1)) * (points.length - 1));
    doc.text(points[idx]!.label, xAt(idx), plotY + plotH + 13, { align: 'center' });
  }

  return y + boxH + 12;
}

function drawVerticalBarsChartPdf(
  doc: jsPDF,
  marginX: number,
  contentW: number,
  cursorY: number,
  pageHeight: number,
  title: string,
  subtitle: string,
  categories: string[],
  series: Array<{ name: string; color: [number, number, number]; values: number[] }>,
  isCurrency: boolean,
): number {
  if (categories.length === 0 || series.length === 0) return cursorY;
  const boxH = 148;
  let y = ensurePdfSpace(doc, cursorY, boxH + 38, pageHeight);
  y = drawSectionHeading(doc, marginX, y, title, subtitle);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentW, boxH, 5, 5, 'FD');

  // Leyenda arriba a la derecha si hay >1 serie
  if (series.length > 1) {
    let lx = marginX + contentW - 12;
    for (let sIdx = series.length - 1; sIdx >= 0; sIdx--) {
      const s = series[sIdx]!;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const tw = doc.getTextWidth(s.name);
      lx -= tw;
      doc.setTextColor(15, 23, 42);
      doc.text(s.name, lx, y + 14);
      lx -= 11;
      doc.setFillColor(s.color[0], s.color[1], s.color[2]);
      doc.rect(lx, y + 8, 7, 7, 'F');
      lx -= 12;
    }
  }

  const padL = 52;
  const padR = 14;
  const padT = series.length > 1 ? 22 : 14;
  const padB = 24;
  const plotX = marginX + padL;
  const plotY = y + padT;
  const plotW = contentW - padL - padR;
  const plotH = boxH - padT - padB;

  const maxVal = Math.max(1, ...series.flatMap((s) => s.values));

  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const gy = plotY + plotH - ratio * plotH;
    const tick = maxVal * ratio;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    const lbl = isCurrency ? formatearMonedaMXN(tick) : formatearNumero(Math.round(tick));
    doc.text(lbl, plotX - 5, gy + 2.5, { align: 'right' });
  }

  const slotW = plotW / categories.length;
  const groupW = Math.min(slotW * 0.72, 34 * series.length);
  const barW = Math.max(4, (groupW - (series.length - 1) * 2) / series.length);

  categories.forEach((cat, cIdx) => {
    const slotCenter = plotX + cIdx * slotW + slotW / 2;
    const groupStart = slotCenter - groupW / 2;
    series.forEach((s, sIdx) => {
      const val = s.values[cIdx] ?? 0;
      const bh = Math.max(1, (val / maxVal) * plotH);
      const bx = groupStart + sIdx * (barW + 2);
      const by = plotY + plotH - bh;
      doc.setFillColor(s.color[0], s.color[1], s.color[2]);
      doc.rect(bx, by, barW, bh, 'F');
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(cat.slice(0, 12), slotCenter, plotY + plotH + 12, { align: 'center' });
  });

  return y + boxH + 12;
}

function drawHorizontalBarsChartPdf(
  doc: jsPDF,
  marginX: number,
  contentW: number,
  cursorY: number,
  pageHeight: number,
  title: string,
  subtitle: string,
  items: Array<{ name: string; value: number }>,
  isCurrency: boolean,
): number {
  if (items.length === 0) return cursorY;
  const rowH = 19;
  const boxH = 22 + items.length * rowH;
  let y = ensurePdfSpace(doc, cursorY, boxH + 38, pageHeight);
  y = drawSectionHeading(doc, marginX, y, title, subtitle);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentW, boxH, 5, 5, 'FD');

  const maxVal = Math.max(1, ...items.map((it) => it.value));
  const barMaxW = contentW - 92;

  items.forEach((it, idx) => {
    const ry = y + 18 + idx * rowH;
    const bw = Math.max(4, (it.value / maxVal) * barMaxW);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(it.name.slice(0, 42), marginX + 10, ry);

    doc.setFont('helvetica', 'bold');
    doc.text(
      isCurrency ? formatearMonedaMXN(it.value) : formatearNumero(it.value),
      marginX + contentW - 10,
      ry,
      { align: 'right' },
    );

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(marginX + 10, ry + 4, barMaxW, 5, 2, 2, 'F');
    doc.setFillColor(idx === 0 ? 15 : 37, idx === 0 ? 23 : 99, idx === 0 ? 42 : 235);
    doc.roundedRect(marginX + 10, ry + 4, bw, 5, 2, 2, 'F');
  });

  return y + boxH + 12;
}

function drawReportSpecificChartsPdf(
  doc: jsPDF,
  params: ParametrosPdfAvanzado,
  marginX: number,
  contentW: number,
  cursorY: number,
  pageHeight: number,
): number {
  let y = cursorY;
  const filas = params.filasPlanas;

  if (params.tipoReporte === 'ventas') {
    const dayMap = new Map<string, number>();
    const hours = Array.from({ length: 24 }, (_, h) => ({
      label: `${String(h).padStart(2, '0')}h`,
      val: 0,
    }));
    for (const r of filas) {
      const k = toLocalDayKey(r.soldAt);
      if (k) dayMap.set(k, (dayMap.get(k) || 0) + Number(r.importePesos || 0));
      const h = Number(r.hora ?? -1);
      if (h >= 0 && h < 24) hours[h]!.val += Number(r.importePesos || 0);
    }
    const dailyPts = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, value]) => ({ label: k.slice(5), value }));
    y = drawAreaLineChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Evolución diaria de ventas',
      'Importe bruto (MXN) acumulado por día',
      dailyPts,
      true,
    );
    const activeHours = hours.filter((h) => h.val > 0);
    y = drawVerticalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Horas pico de venta',
      'Distribución de ingresos por hora del día (MXN)',
      activeHours.map((h) => h.label),
      [{ name: 'Importe', color: [15, 118, 110], values: activeHours.map((h) => h.val) }],
      true,
    );
  } else if (params.tipoReporte === 'productos') {
    const top = [...filas]
      .filter((r) => Number(r.importeVendido || 0) > 0)
      .sort((a, b) => Number(b.importeVendido || 0) - Number(a.importeVendido || 0))
      .slice(0, 8)
      .map((r) => ({ name: String(r.name ?? ''), value: Number(r.importeVendido || 0) }));
    y = drawHorizontalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Top productos por importe vendido',
      'Productos con mayor contribución al periodo filtrado',
      top,
      true,
    );
  } else if (params.tipoReporte === 'categorias') {
    const cats = [...filas]
      .sort((a, b) => Number(b.importeVendido || 0) - Number(a.importeVendido || 0))
      .slice(0, 10);
    y = drawVerticalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Importe por categoría',
      'Comparativa de facturación entre categorías (MXN)',
      cats.map((c) => String(c.name ?? '')),
      [
        {
          name: 'Importe (MXN)',
          color: [37, 99, 235],
          values: cats.map((c) => Number(c.importeVendido || 0)),
        },
      ],
      true,
    );
  } else if (params.tipoReporte === 'pedidos') {
    const dayMap = new Map<string, number>();
    const chMap = new Map<string, { cash: number; stripe: number }>();
    for (const r of filas) {
      const k = toLocalDayKey(r.createdAt);
      if (k) dayMap.set(k, (dayMap.get(k) || 0) + 1);
      const canal = String(r.sourceLabel ?? 'Caja');
      const cur = chMap.get(canal) || { cash: 0, stripe: 0 };
      if (r.paymentMethod === 'CASH') cur.cash += 1;
      else cur.stripe += 1;
      chMap.set(canal, cur);
    }
    const dailyPts = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, value]) => ({ label: k.slice(5), value }));
    y = drawAreaLineChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Tendencia diaria de pedidos',
      'Cantidad de órdenes creadas por día',
      dailyPts,
      false,
    );
    const canals = Array.from(chMap.keys());
    y = drawVerticalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Pedidos por canal y método',
      'Efectivo vs Tarjeta en Caja POS y App Móvil',
      canals,
      [
        { name: 'Efectivo', color: [15, 118, 110], values: canals.map((c) => chMap.get(c)!.cash) },
        { name: 'Tarjeta', color: [37, 99, 235], values: canals.map((c) => chMap.get(c)!.stripe) },
      ],
      false,
    );
  } else if (params.tipoReporte === 'clientes') {
    const top = [...filas]
      .filter((r) => Number(r.gastoPeriodo || 0) > 0)
      .sort((a, b) => Number(b.gastoPeriodo || 0) - Number(a.gastoPeriodo || 0))
      .slice(0, 8)
      .map((r) => ({ name: String(r.name ?? ''), value: Number(r.gastoPeriodo || 0) }));
    y = drawHorizontalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Top clientes por consumo',
      'Clientes con mayor gasto acumulado en el periodo',
      top,
      true,
    );
  } else if (params.tipoReporte === 'caja') {
    const sessions = filas.slice(0, 10);
    y = drawVerticalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Efectivo esperado vs contado',
      'Comparativa de las últimas sesiones filtradas (MXN)',
      sessions.map((s) => `#${s.id}`),
      [
        {
          name: 'Esperado',
          color: [100, 116, 139],
          values: sessions.map((s) => Number(s.esperadoPesos || 0)),
        },
        {
          name: 'Contado',
          color: [37, 99, 235],
          values: sessions.map((s) => Number(s.contadoPesos || 0)),
        },
      ],
      true,
    );
  } else if (params.tipoReporte === 'personal') {
    const staff = [...filas]
      .filter((r) => Number(r.totalCobrado || 0) > 0)
      .sort((a, b) => Number(b.totalCobrado || 0) - Number(a.totalCobrado || 0))
      .slice(0, 10);
    y = drawVerticalBarsChartPdf(
      doc,
      marginX,
      contentW,
      y,
      pageHeight,
      'Cobros por cajero y método',
      'Comparativa de efectivo y tarjeta cobrado por empleado (MXN)',
      staff.map((s) => String(s.name ?? '').split(' ')[0] ?? String(s.name ?? '')),
      [
        {
          name: 'Efectivo',
          color: [15, 118, 110],
          values: staff.map((s) => Number(s.efectivoPesos || 0)),
        },
        {
          name: 'Tarjeta',
          color: [37, 99, 235],
          values: staff.map((s) => Number(s.tarjetaPesos || 0)),
        },
      ],
      true,
    );
  }

  return y;
}

export async function generarReportePdfAvanzado(params: ParametrosPdfAvanzado): Promise<string> {
  await new Promise((resolve) => window.setTimeout(resolve, 30));

  const { opcionesPdf, columnas } = params;
  const orientation =
    opcionesPdf.orientacion === 'auto' ? 'portrait' : opcionesPdf.orientacion;

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: opcionesPdf.tamanoPapel,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 36;
  const contentW = pageWidth - marginX * 2;
  const ahora = new Date();
  const fechaHoraTexto = formatearFechaHora(ahora);
  const fechaArchivo = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(ahora.getDate()).padStart(2, '0')}`;
  const nombreArchivo = `Reporte_${params.fileSlug}_${fechaArchivo}.pdf`;
  const tituloFinal =
    opcionesPdf.tituloPersonalizado.trim() || `Reporte de ${params.reporteLabel}`;

  // ── 1. Encabezado Corporativo (#0F172A + línea #2563EB) ────────────────────
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 68, pageWidth, 3, 'F');

  drawCoffeeIcon(doc, marginX, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(147, 197, 253);
  doc.text("COFFEE'S POS  ·  SISTEMA ADMINISTRATIVO", marginX + 30, 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(255, 255, 255);
  doc.text(tituloFinal, marginX + 30, 46, { maxWidth: contentW - 150 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generado:\n${fechaHoraTexto}`, pageWidth - marginX, 26, { align: 'right' });
  doc.text(`Emitido por: ${params.usuarioNombre}`, pageWidth - marginX, 50, { align: 'right' });

  let cursorY = 84;

  // ── 2. Caja de Metadatos / Filtros Aplicados ───────────────────────────────
  const metaLines: Array<{ label: string; text: string }> = [];
  if (params.filtrosAgrupados.length > 0) {
    const joined = params.filtrosAgrupados
      .map((g) => `${g.grupo}: ${g.items.join(', ')}`)
      .join('   |   ');
    metaLines.push({ label: 'Filtros:', text: joined });
  } else {
    metaLines.push({ label: 'Filtros:', text: 'Todos los registros (sin restricciones)' });
  }
  if (params.resumenConfiguracion) {
    metaLines.push({ label: 'Vista:', text: params.resumenConfiguracion });
  }
  if (params.comparacionTexto) {
    metaLines.push({ label: 'Comparación:', text: params.comparacionTexto });
  }

  const metaBoxH = metaLines.length * 14 + 14;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.7);
  doc.roundedRect(marginX, cursorY, contentW, metaBoxH, 5, 5, 'FD');

  metaLines.forEach((m, idx) => {
    const ly = cursorY + 15 + idx * 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(m.label, marginX + 10, ly);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(m.text, marginX + 68, ly, { maxWidth: contentW - 80 });
  });

  cursorY += metaBoxH + 12;

  // ── 3. Notas Personalizadas (si existen) ───────────────────────────────────
  if (opcionesPdf.notas.trim()) {
    const noteLines = doc.splitTextToSize(
      `Notas: ${opcionesPdf.notas.trim()}`,
      contentW - 18,
    ) as string[];
    const boxH = noteLines.length * 11 + 12;
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(marginX, cursorY, contentW, boxH, 4, 4, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 138);
    doc.text(noteLines, marginX + 9, cursorY + 13);
    cursorY += boxH + 10;
  }

  // ── 4. Tarjetas KPI con franja superior y badge de tendencia ───────────────
  if (opcionesPdf.incluirIndicadores && params.indicadores.length > 0) {
    const gap = 8;
    const cols = Math.min(3, params.indicadores.length);
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const cardH = 50;

    params.indicadores.forEach((ind, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = marginX + col * (cardW + gap);
      const y = cursorY + row * (cardH + gap);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, y, cardW, cardH, 5, 5, 'FD');
      // Franja superior
      doc.setFillColor(idx === 0 ? 15 : 37, idx === 0 ? 23 : 99, idx === 0 ? 42 : 235);
      doc.rect(x, y, cardW, 3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(ind.label.toUpperCase(), x + 9, y + 14, { maxWidth: cardW - 58 });

      if (ind.variacionTexto) {
        const isNeg = ind.variacionTexto.startsWith('-');
        doc.setFillColor(isNeg ? 254 : 236, isNeg ? 242 : 253, isNeg ? 242 : 245);
        doc.roundedRect(x + cardW - 48, y + 6, 40, 13, 3, 3, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(isNeg ? 185 : 4, isNeg ? 28 : 120, isNeg ? 28 : 87);
        doc.text(ind.variacionTexto, x + cardW - 28, y + 14.5, { align: 'center' });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text(ind.valorFormateado, x + 9, y + 32, { maxWidth: cardW - 18 });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text(
        ind.anteriorTexto ? `Anterior: ${ind.anteriorTexto}` : `${params.filasPlanas.length} registros`,
        x + 9,
        y + 44,
        { maxWidth: cardW - 18 },
      );
    });

    const totalRows = Math.ceil(params.indicadores.length / cols);
    cursorY += totalRows * (cardH + gap) + 8;
  }

  // ── 5. Gráficas específicas por tipo de reporte ────────────────────────────
  if (opcionesPdf.incluirGrafica) {
    cursorY = drawReportSpecificChartsPdf(doc, params, marginX, contentW, cursorY, pageHeight);
  }

  // ── 6. Dos tarjetas lado a lado: Gráfica/Resumen + Top barras horizontales ─
  if ((opcionesPdf.incluirGrafica || opcionesPdf.incluirDesglose) && params.slices.length > 0) {
    const boxH = 148;
    if (cursorY + boxH + 20 > pageHeight - 40) {
      doc.addPage();
      cursorY = 38;
    }

    const gap = 10;
    const leftW = contentW * 0.45;
    const rightW = contentW - leftW - gap;
    const rightX = marginX + leftW + gap;

    // Tarjeta izquierda: Gráfica de dona + leyenda resumida
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, cursorY, leftW, boxH, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(params.graficaLabel, marginX + 10, cursorY + 16, { maxWidth: leftW - 20 });

    const chartUrl = opcionesPdf.incluirGrafica ? renderPieToDataUrl(params.slices) : null;
    if (chartUrl) {
      doc.addImage(chartUrl, 'PNG', marginX + 8, cursorY + 24, 112, 112);
    }

    const legendX = chartUrl ? marginX + 126 : marginX + 12;
    const legendW = leftW - (legendX - marginX) - 8;
    params.slices.slice(0, 6).forEach((s, idx) => {
      const ly = cursorY + 34 + idx * 18;
      doc.setFillColor(s.color);
      doc.rect(legendX, ly - 6, 7, 7, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(`${s.nombre.slice(0, 18)} (${s.porcentaje.toFixed(1)}%)`, legendX + 11, ly, {
        maxWidth: legendW - 11,
      });
    });

    // Tarjeta derecha: Barras horizontales proporcionales (estilo "Top Productos por Importe")
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(rightX, cursorY, rightW, boxH, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Desglose Principal', rightX + 10, cursorY + 16);

    const topItems = params.slices.slice(0, 6);
    const maxVal = Math.max(1, ...topItems.map((s) => s.valor));
    topItems.forEach((s, idx) => {
      const ry = cursorY + 32 + idx * 19;
      const barAreaX = rightX + 10;
      const barMaxW = rightW - 80;
      const barW = Math.max(4, (s.valor / maxVal) * barMaxW);
      const valText = params.mostrarMontoEnDesglose
        ? formatearMonedaMXN(s.monto || 0)
        : String(s.cantidad);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(s.nombre.slice(0, 26), barAreaX, ry);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(valText, rightX + rightW - 10, ry, { align: 'right' });

      doc.setFillColor(241, 245, 249);
      doc.roundedRect(barAreaX, ry + 4, barMaxW, 5, 2, 2, 'F');
      doc.setFillColor(idx === 0 ? 15 : 37, idx === 0 ? 23 : 99, idx === 0 ? 42 : 235);
      doc.roundedRect(barAreaX, ry + 4, barW, 5, 2, 2, 'F');
    });

    cursorY += boxH + 16;
  }

  // ── 6. Tabla de Detalle con barra lateral y paginación limpia ──────────────
  if (opcionesPdf.incluirDetalle) {
    if (cursorY + 70 > pageHeight - 40) {
      doc.addPage();
      cursorY = 38;
    }
    cursorY = drawSectionHeading(
      doc,
      marginX,
      cursorY,
      `Detalle de ${params.reporteLabel}`,
      `${params.filasPlanas.length} registro(s) incluidos según los filtros aplicados`,
    );

    const head = [columnas.map((c) => c.header)];
    const body: RowInput[] = [];

    if (params.gruposDetalle.length > 0) {
      for (const grp of params.gruposDetalle) {
        body.push([
          {
            content: `${grp.titulo} (${grp.filas.length})`,
            colSpan: columnas.length,
            styles: { fillColor: [239, 246, 255], fontStyle: 'bold', textColor: [30, 58, 138] },
          },
        ]);
        for (const r of grp.filas) {
          body.push(columnas.map((c) => formatCell(r, c)));
        }
        if (grp.subtotales) {
          body.push(
            grp.subtotales.map((val) => ({
              content: val,
              styles: { fillColor: [248, 250, 252], fontStyle: 'bold' },
            })),
          );
        }
      }
    } else {
      for (const r of params.filasPlanas) {
        body.push(columnas.map((c) => formatCell(r, c)));
      }
    }

    if (params.totales) {
      body.push(
        params.totales.map((val) => ({
          content: val,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold', textColor: [15, 23, 42] },
        })),
      );
    }

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, bottom: 44 },
      head,
      body,
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 4.5, overflow: 'linebreak', textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: (data) => {
        const col = columnas[data.column.index];
        if (col?.align === 'right') data.cell.styles.halign = 'right';
        else if (col?.align === 'center') data.cell.styles.halign = 'center';
      },
    });

    cursorY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) +
      16;
  }

  // ── 7. Bloque de Firmas al final ───────────────────────────────────────────
  if (cursorY + 58 > pageHeight - 36) {
    doc.addPage();
    cursorY = 48;
  }
  const sigY = cursorY + 12;
  const sigW = (contentW - 40) / 3;
  const sigLabels = ['Elaboró (Administración)', 'Revisó (Gerencia)', 'Vo. Bo. (Dirección)'];
  sigLabels.forEach((lbl, idx) => {
    const sx = marginX + idx * (sigW + 20);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.7);
    doc.line(sx, sigY + 22, sx + sigW, sigY + 22);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, sx + sigW / 2, sigY + 33, { align: 'center' });
  });

  // ── 8. Pie de página exacto en todas las páginas (sin hojas en blanco) ─────
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 28, pageWidth - marginX, pageHeight - 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `COFFEE'S POS · Reporte Administrativo · Emitido por ${params.usuarioNombre}`,
      marginX,
      pageHeight - 17,
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - marginX, pageHeight - 17, {
      align: 'right',
    });
  }

  doc.save(nombreArchivo);
  return nombreArchivo;
}
