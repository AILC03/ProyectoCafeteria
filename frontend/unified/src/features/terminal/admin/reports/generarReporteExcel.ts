import ExcelJS from 'exceljs';
import { saveCsvToBrowser } from '../downloads/csvDownload';
import {
  formatearFechaHora,
  type ColumnaDefinicion,
  type FilaEnriquecida,
  type GrupoDetalle,
  type IndicadorReporte,
  type OpcionesPdf,
  type SliceGrafica,
} from './reportesConfig';
import { renderPieToDataUrl } from './generarReportePdf';

export interface ParametrosExcelReporte {
  reporteLabel: string;
  fileSlug: string;
  graficaLabel: string;
  usuarioNombre: string;
  filtrosAgrupados: Array<{ grupo: string; items: string[] }>;
  ordenTexto: string;
  agrupacionTexto: string;
  topNTexto: string;
  comparacionTexto?: string;
  indicadores: Array<
    IndicadorReporte & {
      anteriorNumerico?: number;
      anteriorTexto?: string;
      variacionFraccion?: number;
      variacionTexto?: string;
      delta?: number;
    }
  >;
  slices: SliceGrafica[];
  mostrarMontoEnDesglose: boolean;
  columnas: ColumnaDefinicion[];
  filasPlanas: FilaEnriquecida[];
  gruposDetalle: GrupoDetalle[];
  opcionesPdf: OpcionesPdf;
}

const CURRENCY_FMT = '"$"#,##0.00';
const INT_FMT = '#,##0';

function colLetter(idx1: number): string {
  let n = idx1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sanitizeExcelText(text: string): string {
  if (!text) return '';
  const first = text.charAt(0);
  if (first === '=' || first === '+' || first === '-' || first === '@') return `'${text}`;
  return text;
}

export async function generarReporteExcel(params: ParametrosExcelReporte): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Coffee's POS";
  const ahora = new Date();
  wb.created = ahora;

  const fechaArchivo = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(ahora.getDate()).padStart(2, '0')}`;
  const nombreArchivo = `Reporte_${params.fileSlug}_${fechaArchivo}.xlsx`;
  const titulo = params.opcionesPdf.tituloPersonalizado.trim() || `Reporte de ${params.reporteLabel}`;
  const subtitulo = `Generado: ${formatearFechaHora(ahora)}  |  Emitido por: ${params.usuarioNombre}`;

  // ── Hoja 1: Resumen ────────────────────────────────────────────────────────
  const ws1 = wb.addWorksheet('Resumen Ejecutivo', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }],
  });
  ws1.columns = [{ width: 30 }, { width: 20 }, { width: 16 }, { width: 22 }];

  ws1.mergeCells('A1:D1');
  const tCell = ws1.getCell('A1');
  tCell.value = `COFFEE'S POS — ${titulo}`;
  tCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  tCell.alignment = { vertical: 'middle', indent: 1 };
  ws1.getRow(1).height = 28;

  ws1.mergeCells('A2:D2');
  const sCell = ws1.getCell('A2');
  sCell.value = subtitulo;
  sCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FFFFFFFF' } };
  sCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
  sCell.alignment = { vertical: 'middle', indent: 1 };
  ws1.getRow(2).height = 20;

  let cursor = 4;
  if (params.opcionesPdf.incluirIndicadores && params.indicadores.length > 0) {
    const kh = ws1.getRow(cursor);
    kh.values = ['Indicador', 'Valor Actual', 'Valor Anterior', 'Variación'];
    kh.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    });
    cursor += 1;
    for (const ind of params.indicadores) {
      const r = ws1.getRow(cursor);
      r.values = [ind.label, ind.valorFormateado, ind.anteriorTexto ?? '—', ind.variacionTexto ?? '—'];
      cursor += 1;
    }
    cursor += 1;
  }

  if (params.opcionesPdf.incluirDesglose && params.slices.length > 0) {
    const dh = ws1.getRow(cursor);
    dh.values = [
      `Desglose (${params.graficaLabel})`,
      'Cantidad',
      'Porcentaje',
      ...(params.mostrarMontoEnDesglose ? ['Monto (MXN)'] : []),
    ];
    dh.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    });
    cursor += 1;
    for (const sl of params.slices) {
      const r = ws1.getRow(cursor);
      r.values = [
        sl.nombre,
        sl.cantidad,
        sl.porcentaje / 100,
        ...(params.mostrarMontoEnDesglose ? [sl.monto || 0] : []),
      ];
      r.getCell(2).numFmt = INT_FMT;
      r.getCell(3).numFmt = '0.0%';
      if (params.mostrarMontoEnDesglose) r.getCell(4).numFmt = CURRENCY_FMT;
      cursor += 1;
    }
  }

  if (params.opcionesPdf.incluirGraficaExcel && params.slices.length > 0) {
    const chartUrl = renderPieToDataUrl(params.slices);
    if (chartUrl) {
      const imgId = wb.addImage({ base64: chartUrl, extension: 'png' });
      ws1.addImage(imgId, {
        tl: { col: 5, row: 3 },
        ext: { width: 290, height: 290 },
      });
    }
  }

  // ── Hoja 2: Detalle ────────────────────────────────────────────────────────
  if (params.opcionesPdf.incluirDetalle) {
    const ws2 = wb.addWorksheet('Detalle', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 3 }],
    });
    ws2.columns = params.columnas.map((c) => ({
      width: Math.max(14, Math.min(36, c.header.length + 10)),
    }));
    const colCount = Math.max(1, params.columnas.length);
    ws2.mergeCells(1, 1, 1, colCount);
    const dTitle = ws2.getCell(1, 1);
    dTitle.value = `${titulo} — Detalle (${params.filasPlanas.length} registros)`;
    dTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    dTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    ws2.getRow(1).height = 26;

    const headerRow = ws2.getRow(3);
    headerRow.values = params.columnas.map((c) => c.header);
    headerRow.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    });

    let rIdx = 4;
    const rowsToWrite = params.filasPlanas;
    for (const row of rowsToWrite) {
      const r = ws2.getRow(rIdx);
      r.values = params.columnas.map((col) => {
        const raw = col.getRaw(row);
        if (raw === null || raw === undefined) return '';
        if (col.sortType === 'number') return Number(raw);
        if (col.sortType === 'date') return col.format ? col.format(row) : String(raw);
        return sanitizeExcelText(col.format ? col.format(row) : String(raw));
      });
      params.columnas.forEach((col, cIdx) => {
        if (col.sortType === 'number') {
          r.getCell(cIdx + 1).numFmt = col.isCurrency ? CURRENCY_FMT : INT_FMT;
        }
      });
      rIdx += 1;
    }

    if (rowsToWrite.length > 0 && params.columnas.some((c) => c.totalTipo)) {
      const lastData = rIdx - 1;
      const totRow = ws2.getRow(rIdx);
      totRow.values = params.columnas.map((col, cIdx) => {
        if (cIdx === 0 && !col.totalTipo) return `Totales (${rowsToWrite.length})`;
        if (!col.totalTipo) return '';
        if (col.totalTipo === 'count') return rowsToWrite.length;
        const letter = colLetter(cIdx + 1);
        return { formula: `SUM(${letter}4:${letter}${lastData})` };
      });
      totRow.eachCell((c, colNum) => {
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
        const col = params.columnas[colNum - 1];
        if (col?.sortType === 'number') {
          c.numFmt = col.isCurrency ? CURRENCY_FMT : INT_FMT;
        }
      });
      ws2.autoFilter = { from: 'A3', to: `${colLetter(colCount)}${lastData}` };
    }
  }

  // ── Hoja 3: Filtros Aplicados ──────────────────────────────────────────────
  if (params.opcionesPdf.incluirHojaFiltros) {
    const ws3 = wb.addWorksheet('Filtros Aplicados');
    ws3.columns = [{ width: 24 }, { width: 64 }];
    ws3.getRow(1).values = ['Parámetro / Grupo', 'Valor aplicado'];
    ws3.getRow(1).eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    });
    let fRow = 2;
    ws3.getRow(fRow++).values = ['Orden', params.ordenTexto];
    ws3.getRow(fRow++).values = ['Agrupación', params.agrupacionTexto];
    ws3.getRow(fRow++).values = ['Límite Top N', params.topNTexto];
    if (params.comparacionTexto) ws3.getRow(fRow++).values = ['Comparación', params.comparacionTexto];
    for (const grp of params.filtrosAgrupados) {
      ws3.getRow(fRow++).values = [grp.grupo, grp.items.join(' · ')];
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveCsvToBrowser(blob, nombreArchivo);
  return nombreArchivo;
}
