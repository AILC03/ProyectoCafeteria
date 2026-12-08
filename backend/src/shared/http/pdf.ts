// Generador PDF acotado para reportes tabulares administrativos.
// No usa dependencias externas: produce PDF 1.4 con fuentes base Helvetica y
// Helvetica-Bold (WinAnsiEncoding), orientación vertical A4, encabezado corporativo
// apto para impresión, tarjetas de resumen y tabla paginada.

export type PdfTableReport = {
  title: string;
  /** Líneas informativas bajo el título (periodo, método, generación). */
  metadata: readonly string[];
  /** Resumen breve antes de la tabla. */
  summary: readonly string[];
  headers: readonly string[];
  /** Una fila por registro; cada celda se ajusta al ancho de su columna. */
  rows: readonly (readonly string[])[];
  /** Proporciones opcionales por columna; por defecto se reparten por igual. */
  columnRatios?: readonly number[];
};

const PAGE_WIDTH = 595; // A4 vertical (portrait)
const PAGE_HEIGHT = 842;
const MARGIN = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_Y = 26;
const BOTTOM_LIMIT = MARGIN + 22;

const BRAND_SIZE = 8;
const TITLE_SIZE = 17;
const META_SIZE = 8.5;
const KPI_LABEL_SIZE = 7;
const KPI_VALUE_SIZE = 10.5;
const HEADER_SIZE = 7.5;
const BODY_SIZE = 7.5;
const LINE_GAP = 2;
const CELL_PADDING_X = 4;
const CELL_PADDING_Y = 4;
const MAX_CELL_LINES = 14;

/** Reparto proporcional por defecto para la tabla de ventas en formato vertical. */
export const SALES_PDF_COLUMN_RATIOS = [0.12, 0.09, 0.19, 0.1, 0.13, 0.37] as const;

type PdfFont = 'F1' | 'F2';

const WIN_ANSI_EXTRA: Record<string, number> = {
  '€': 0x80,
  '‚': 0x82,
  ƒ: 0x83,
  '„': 0x84,
  '…': 0x85,
  '†': 0x86,
  '‡': 0x87,
  ˆ: 0x88,
  '‰': 0x89,
  Š: 0x8a,
  '‹': 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '˜': 0x98,
  '™': 0x99,
  š: 0x9a,
  '›': 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
};

/** Convierte a bytes WinAnsi sustituyendo lo que la fuente base no cubre. */
function encodeWinAnsi(value: string): string {
  let encoded = '';
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (WIN_ANSI_EXTRA[character] !== undefined) {
      encoded += String.fromCharCode(WIN_ANSI_EXTRA[character]!);
    } else if (code === 0x09) {
      encoded += ' ';
    } else if (code >= 0x20 && code <= 0x7e) {
      encoded += character;
    } else if (code >= 0xa0 && code <= 0xff) {
      encoded += character;
    } else {
      encoded += '?';
    }
  }
  return encoded;
}

function escapePdfText(value: string): string {
  return encodeWinAnsi(value).replace(/[\\()]/g, (match) => `\\${match}`);
}

function textCommand(
  x: number,
  y: number,
  size: number,
  value: string,
  font: PdfFont = 'F1',
): string {
  return `BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfText(value)}) Tj ET`;
}

function filledRect(
  x: number,
  bottomY: number,
  width: number,
  height: number,
  rgb: string,
): string {
  return `${rgb} rg ${x.toFixed(2)} ${bottomY.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`;
}

function strokedRect(
  x: number,
  bottomY: number,
  width: number,
  height: number,
  rgb: string,
  lineWidth = 0.6,
): string {
  return `${lineWidth.toFixed(2)} w ${rgb} RG ${x.toFixed(2)} ${bottomY.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`;
}

function lineSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rgb = '0.82 0.85 0.90',
  lineWidth = 0.5,
): string {
  return `${lineWidth.toFixed(2)} w ${rgb} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`;
}

/** Ancho aproximado de Helvetica para partir texto dentro de una columna. */
function maxCharacters(width: number, size: number): number {
  return Math.max(1, Math.floor((width - CELL_PADDING_X * 2) / (size * 0.54)));
}

function wrapCell(value: string, width: number, size: number): string[] {
  const limit = maxCharacters(width, size);
  const lines: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    if (paragraph.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/)) {
      let pending = word;
      while (pending.length > limit) {
        if (current.length > 0) {
          lines.push(current);
          current = '';
        }
        lines.push(pending.slice(0, limit));
        pending = pending.slice(limit);
      }
      if (current.length === 0) {
        current = pending;
      } else if (`${current} ${pending}`.length <= limit) {
        current = `${current} ${pending}`;
      } else {
        lines.push(current);
        current = pending;
      }
    }
    lines.push(current);
  }
  if (lines.length <= MAX_CELL_LINES) return lines;
  const truncated = lines.slice(0, MAX_CELL_LINES);
  const last = truncated[MAX_CELL_LINES - 1] ?? '';
  truncated[MAX_CELL_LINES - 1] =
    last.length >= limit ? `${last.slice(0, Math.max(1, limit - 1))}…` : `${last}…`;
  return truncated;
}

function splitLabelValue(line: string): { label: string; value: string } | null {
  const index = line.indexOf(':');
  if (index <= 0) return null;
  return {
    label: line.slice(0, index + 1),
    value: line.slice(index + 1).trim(),
  };
}

function columnWidths(report: PdfTableReport): number[] {
  const ratios =
    report.columnRatios !== undefined && report.columnRatios.length === report.headers.length
      ? report.columnRatios
      : report.headers.map(() => 1 / report.headers.length);
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  return ratios.map((ratio) => (CONTENT_WIDTH * ratio) / total);
}

function drawDocumentHeader(page: string[], report: PdfTableReport, isFirstPage: boolean): number {
  let y = PAGE_HEIGHT - MARGIN;

  // Franja superior sobria apta para impresión en blanco/negro o color.
  page.push(filledRect(MARGIN, y - 3, CONTENT_WIDTH, 3, '0.06 0.09 0.16'));
  page.push(filledRect(MARGIN, y - 5, CONTENT_WIDTH, 1.5, '0.71 0.33 0.04'));
  y -= 17;

  page.push('0.71 0.33 0.04 rg');
  page.push(textCommand(MARGIN, y, BRAND_SIZE, "COFFEE'S POS", 'F2'));
  page.push('0.40 0.45 0.53 rg');
  page.push(textCommand(PAGE_WIDTH - MARGIN - 116, y, BRAND_SIZE, 'REPORTE ADMINISTRATIVO', 'F1'));
  y -= TITLE_SIZE + 3;

  page.push('0.06 0.09 0.16 rg');
  page.push(textCommand(MARGIN, y, TITLE_SIZE, report.title, 'F2'));
  y -= 10;

  if (!isFirstPage) {
    page.push(lineSegment(MARGIN, y, PAGE_WIDTH - MARGIN, y, '0.82 0.85 0.90', 0.75));
    return y - 10;
  }

  // Tarjeta de metadatos.
  if (report.metadata.length > 0) {
    const metaBoxHeight = report.metadata.length * (META_SIZE + 3.5) + 12;
    const metaBottom = y - metaBoxHeight;
    page.push(filledRect(MARGIN, metaBottom, CONTENT_WIDTH, metaBoxHeight, '0.97 0.98 0.99'));
    page.push(strokedRect(MARGIN, metaBottom, CONTENT_WIDTH, metaBoxHeight, '0.84 0.87 0.91', 0.6));

    let metaY = y - 14;
    for (const line of report.metadata) {
      const parsed = splitLabelValue(line);
      if (parsed) {
        page.push('0.20 0.25 0.33 rg');
        page.push(textCommand(MARGIN + 10, metaY, META_SIZE, parsed.label, 'F2'));
        const labelOffset = Math.min(115, parsed.label.length * (META_SIZE * 0.56) + 6);
        page.push('0.06 0.09 0.16 rg');
        page.push(textCommand(MARGIN + 10 + labelOffset, metaY, META_SIZE, parsed.value, 'F1'));
      } else {
        page.push('0.06 0.09 0.16 rg');
        page.push(textCommand(MARGIN + 10, metaY, META_SIZE, line, 'F1'));
      }
      metaY -= META_SIZE + 3.5;
    }
    y = metaBottom - 10;
  }

  // Tarjetas de resumen (KPIs) en filas de hasta 4 columnas.
  if (report.summary.length > 0) {
    const gap = 8;
    const cols = Math.min(4, report.summary.length);
    const cardWidth = (CONTENT_WIDTH - gap * (cols - 1)) / cols;
    const cardHeight = 36;
    const rowsCount = Math.ceil(report.summary.length / cols);

    for (let rowIndex = 0; rowIndex < rowsCount; rowIndex += 1) {
      const slice = report.summary.slice(rowIndex * cols, (rowIndex + 1) * cols);
      const cardBottom = y - cardHeight;
      slice.forEach((entry, colIndex) => {
        const cardX = MARGIN + colIndex * (cardWidth + gap);
        page.push(filledRect(cardX, cardBottom, cardWidth, cardHeight, '0.98 0.98 0.99'));
        page.push(strokedRect(cardX, cardBottom, cardWidth, cardHeight, '0.84 0.87 0.91', 0.6));
        const parsed = splitLabelValue(entry);
        if (parsed) {
          const cleanLabel = parsed.label.replace(/:$/, '');
          page.push('0.40 0.45 0.53 rg');
          page.push(textCommand(cardX + 8, y - 12, KPI_LABEL_SIZE, cleanLabel, 'F1'));
          page.push('0.06 0.09 0.16 rg');
          page.push(textCommand(cardX + 8, y - 27, KPI_VALUE_SIZE, parsed.value, 'F2'));
        } else {
          page.push('0.06 0.09 0.16 rg');
          page.push(textCommand(cardX + 8, y - 22, META_SIZE, entry, 'F2'));
        }
      });
      y = cardBottom - 10;
    }
  }

  page.push('0 0 0 rg');
  return y;
}

function buildPages(report: PdfTableReport): string[][] {
  const widths = columnWidths(report);
  const headerLines = report.headers.map((header, index) =>
    wrapCell(header, widths[index]!, HEADER_SIZE),
  );
  const headerHeight =
    Math.max(...headerLines.map((lines) => lines.length)) * (HEADER_SIZE + LINE_GAP) +
    CELL_PADDING_Y * 2;
  const pages: string[][] = [];
  let page: string[] = [];
  let y = 0;

  const drawTableHeader = () => {
    page.push(filledRect(MARGIN, y - headerHeight, CONTENT_WIDTH, headerHeight, '0.92 0.94 0.96'));
    page.push(lineSegment(MARGIN, y, PAGE_WIDTH - MARGIN, y, '0.15 0.20 0.29', 1));
    page.push(
      lineSegment(
        MARGIN,
        y - headerHeight,
        PAGE_WIDTH - MARGIN,
        y - headerHeight,
        '0.15 0.20 0.29',
        0.9,
      ),
    );
    page.push('0.06 0.09 0.16 rg');
    let x = MARGIN;
    headerLines.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        page.push(
          textCommand(
            x + CELL_PADDING_X,
            y - CELL_PADDING_Y - HEADER_SIZE - lineIndex * (HEADER_SIZE + LINE_GAP),
            HEADER_SIZE,
            line,
            'F2',
          ),
        );
      });
      x += widths[index]!;
    });
    y -= headerHeight;
  };

  const newPage = (isFirstPage: boolean) => {
    page = [];
    pages.push(page);
    y = drawDocumentHeader(page, report, isFirstPage);
    drawTableHeader();
  };

  newPage(true);

  if (report.rows.length === 0) {
    const emptyHeight = 28;
    page.push(filledRect(MARGIN, y - emptyHeight, CONTENT_WIDTH, emptyHeight, '0.99 0.99 1'));
    page.push(
      strokedRect(MARGIN, y - emptyHeight, CONTENT_WIDTH, emptyHeight, '0.85 0.88 0.91', 0.5),
    );
    page.push('0.40 0.45 0.53 rg');
    page.push(
      textCommand(
        MARGIN + 10,
        y - 17,
        META_SIZE,
        'No se encontraron registros para el periodo seleccionado.',
        'F1',
      ),
    );
  } else {
    report.rows.forEach((row, rowIndex) => {
      const cells = row.map((cell, index) => wrapCell(cell, widths[index]!, BODY_SIZE));
      const rowHeight =
        Math.max(...cells.map((lines) => lines.length)) * (BODY_SIZE + LINE_GAP) +
        CELL_PADDING_Y * 2;
      if (y - rowHeight < BOTTOM_LIMIT) {
        newPage(false);
      }
      if (rowIndex % 2 === 1) {
        page.push(filledRect(MARGIN, y - rowHeight, CONTENT_WIDTH, rowHeight, '0.97 0.98 0.99'));
      }
      page.push('0.10 0.14 0.21 rg');
      let x = MARGIN;
      cells.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          page.push(
            textCommand(
              x + CELL_PADDING_X,
              y - CELL_PADDING_Y - BODY_SIZE - lineIndex * (BODY_SIZE + LINE_GAP),
              BODY_SIZE,
              line,
              'F1',
            ),
          );
        });
        x += widths[index]!;
      });
      page.push(
        lineSegment(
          MARGIN,
          y - rowHeight,
          PAGE_WIDTH - MARGIN,
          y - rowHeight,
          '0.87 0.89 0.93',
          0.45,
        ),
      );
      y -= rowHeight;
    });
  }

  pages.forEach((content, index) => {
    content.push(
      lineSegment(MARGIN, FOOTER_Y + 12, PAGE_WIDTH - MARGIN, FOOTER_Y + 12, '0.84 0.87 0.91', 0.5),
    );
    content.push('0.45 0.50 0.58 rg');
    content.push(
      textCommand(MARGIN, FOOTER_Y, 7.5, "Coffee's POS · Documento para impresión", 'F1'),
    );
    content.push(
      textCommand(
        PAGE_WIDTH - MARGIN - 54,
        FOOTER_Y,
        7.5,
        `Página ${index + 1} de ${pages.length}`,
        'F1',
      ),
    );
  });
  return pages;
}

/**
 * Serializa un reporte tabular completo a un único Buffer PDF. Los encabezados
 * se repiten en cada página y nunca se emite un documento parcial.
 */
export function serializePdfReport(report: PdfTableReport): Buffer {
  const pages = buildPages(report);
  const objects: string[] = [''];
  const add = (content: string): number => {
    objects.push(content);
    return objects.length - 1;
  };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  const pagesPlaceholder = add('');
  const fontId = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  const boldFontId = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  const kids: string[] = [];
  for (const commands of pages) {
    const content = commands.join('\n');
    const contentId = add(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    );
    const pageId = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    kids.push(`${pageId} 0 R`);
  }
  objects[pagesPlaceholder] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;

  let output = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(output, 'latin1');
    output += `${id} 0 obj\n${objects[id]!}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(output, 'latin1');
  output += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    output += `${offsets[id]!.toString().padStart(10, '0')} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(output, 'latin1');
}
