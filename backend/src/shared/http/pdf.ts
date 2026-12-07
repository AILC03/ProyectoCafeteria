// Generador PDF mínimo y acotado para reportes tabulares administrativos.
// No usa dependencias externas: produce PDF 1.4 con la fuente base Helvetica
// (WinAnsiEncoding), paginación vertical y una tabla con ajuste de texto.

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

const PAGE_WIDTH = 842; // A4 horizontal
const PAGE_HEIGHT = 595;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TITLE_SIZE = 18;
const META_SIZE = 9;
const HEADER_SIZE = 9;
const BODY_SIZE = 8;
const LINE_GAP = 2;
const CELL_PADDING_X = 3;
const CELL_PADDING_Y = 3;
const MAX_CELL_LINES = 14;

/** Reparto proporcional por defecto para la tabla de ventas. */
export const SALES_PDF_COLUMN_RATIOS = [0.11, 0.08, 0.18, 0.1, 0.13, 0.4] as const;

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

function textCommand(x: number, y: number, size: number, value: string): string {
  return `BT /F1 ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfText(value)}) Tj ET`;
}

/** Ancho aproximado de Helvetica para partir texto dentro de una columna. */
function maxCharacters(width: number, size: number): number {
  return Math.max(1, Math.floor((width - CELL_PADDING_X * 2) / (size * 0.53)));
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

function columnWidths(report: PdfTableReport): number[] {
  const ratios =
    report.columnRatios !== undefined && report.columnRatios.length === report.headers.length
      ? report.columnRatios
      : report.headers.map(() => 1 / report.headers.length);
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  return ratios.map((ratio) => (CONTENT_WIDTH * ratio) / total);
}

function horizontalLine(y: number): string {
  return `${MARGIN} ${y.toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${y.toFixed(2)} l S`;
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

  const tableHeader = () => {
    page.push('0.85 0.85 0.85 rg');
    page.push(
      `${MARGIN} ${(y - headerHeight).toFixed(2)} ${CONTENT_WIDTH.toFixed(2)} ${headerHeight.toFixed(2)} re f`,
    );
    page.push('0 0 0 rg');
    let x = MARGIN;
    headerLines.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        page.push(
          textCommand(
            x + CELL_PADDING_X,
            y - CELL_PADDING_Y - HEADER_SIZE - lineIndex * (HEADER_SIZE + LINE_GAP),
            HEADER_SIZE,
            line,
          ),
        );
      });
      x += widths[index]!;
    });
    page.push(horizontalLine(y));
    y -= headerHeight;
  };

  const newPage = () => {
    page = [];
    pages.push(page);
    page.push(textCommand(MARGIN, PAGE_HEIGHT - MARGIN - TITLE_SIZE, TITLE_SIZE, report.title));
    y = PAGE_HEIGHT - MARGIN - TITLE_SIZE - 10;
    for (const line of report.metadata) {
      page.push(textCommand(MARGIN, y, META_SIZE, line));
      y -= META_SIZE + LINE_GAP;
    }
    if (report.summary.length > 0) y -= 4;
    for (const line of report.summary) {
      page.push(textCommand(MARGIN, y, META_SIZE, line));
      y -= META_SIZE + LINE_GAP;
    }
    y -= 6;
    tableHeader();
  };

  newPage();
  for (const row of report.rows) {
    const cells = row.map((cell, index) => wrapCell(cell, widths[index]!, BODY_SIZE));
    const rowHeight =
      Math.max(...cells.map((lines) => lines.length)) * (BODY_SIZE + LINE_GAP) + CELL_PADDING_Y * 2;
    if (y - rowHeight < MARGIN + 16) {
      newPage();
    }
    let x = MARGIN;
    cells.forEach((lines, index) => {
      lines.forEach((line, lineIndex) => {
        page.push(
          textCommand(
            x + CELL_PADDING_X,
            y - CELL_PADDING_Y - BODY_SIZE - lineIndex * (BODY_SIZE + LINE_GAP),
            BODY_SIZE,
            line,
          ),
        );
      });
      x += widths[index]!;
    });
    page.push(horizontalLine(y));
    y -= rowHeight;
  }

  pages.forEach((content, index) => {
    content.push(
      textCommand(
        PAGE_WIDTH - MARGIN - 60,
        MARGIN / 2,
        META_SIZE,
        `Página ${index + 1} de ${pages.length}`,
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
  const kids: string[] = [];
  for (const commands of pages) {
    const content = commands.join('\n');
    const contentId = add(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    );
    const pageId = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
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
