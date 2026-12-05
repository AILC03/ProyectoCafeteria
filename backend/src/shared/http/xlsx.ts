import { crc32, deflateRawSync } from 'node:zlib';

export type XlsxStyleIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
// 0: default
// 1: title (bold 14pt, dark blue text)
// 2: subtitle / meta label (bold 10pt, muted)
// 3: table header (bold white text on #1F4E78 fill, thin borders)
// 4: currency ($#,##0.00)
// 5: integer (#,##0)
// 6: kpi label (bold, light blue fill #D9E1F2, thin borders)
// 7: kpi currency (bold $#,##0.00, light blue fill #D9E1F2, thin borders)

export type XlsxCellValue =
  | { type: 'string'; value: string; style?: XlsxStyleIndex }
  | { type: 'number'; value: number; style?: XlsxStyleIndex };

export type XlsxRow = readonly XlsxCellValue[];

export type XlsxChartSeries = {
  name: string;
  categoriesFormula: string;
  valuesFormula: string;
  colorHex?: string;
};

export type XlsxChartSpec = {
  title: string;
  kind: 'bar' | 'line';
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  series: readonly XlsxChartSeries[];
  valueAxisTitle?: string;
};

export type XlsxSheet = {
  name: string;
  colWidths: readonly number[];
  rows: readonly XlsxRow[];
  charts?: readonly XlsxChartSpec[];
};

type ZipEntry = {
  name: string;
  data: Buffer;
};

function createZip(entries: readonly ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const compressed = deflateRawSync(entry.data);
    const crc = crc32(entry.data) >>> 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function columnLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function renderStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
  </numFmts>
  <fonts count="4">
    <font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="15"/><color rgb="FF1F4E78"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF334155"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function renderWorksheetXml(sheet: XlsxSheet, drawingRelId?: string): string {
  const colsXml = sheet.colWidths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const rowsXml = sheet.rows
    .map((row, rIndex) => {
      const rowNum = rIndex + 1;
      const cellsXml = row
        .map((cell, cIndex) => {
          const ref = `${columnLetter(cIndex)}${rowNum}`;
          const styleAttr = cell.style ? ` s="${cell.style}"` : '';
          if (cell.type === 'number') {
            const safeVal = Number.isFinite(cell.value) ? cell.value : 0;
            return `<c r="${ref}"${styleAttr}><v>${safeVal}</v></c>`;
          }
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  const drawingXml = drawingRelId ? `<drawing r:id="${drawingRelId}"/>` : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${drawingXml}
</worksheet>`;
}

function renderChartXml(chart: XlsxChartSpec): string {
  const catAxId = 100001;
  const valAxId = 100002;
  const palette = ['1F4E78', '2E75B6', '70AD47', 'ED7D31'];

  const seriesXml = chart.series
    .map((s, idx) => {
      const color = s.colorHex ?? palette[idx % palette.length]!;
      const spPr =
        chart.kind === 'line'
          ? `<c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>`
          : `<c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></c:spPr>`;
      return `<c:ser>
        <c:idx val="${idx}"/>
        <c:order val="${idx}"/>
        <c:tx><c:v>${escapeXml(s.name)}</c:v></c:tx>
        ${spPr}
        <c:cat><c:strRef><c:f>${escapeXml(s.categoriesFormula)}</c:f></c:strRef></c:cat>
        <c:val><c:numRef><c:f>${escapeXml(s.valuesFormula)}</c:f></c:numRef></c:val>
      </c:ser>`;
    })
    .join('');

  const plotTypeXml =
    chart.kind === 'line'
      ? `<c:lineChart>
          <c:grouping val="standard"/>
          <c:varyColors val="0"/>
          ${seriesXml}
          <c:axId val="${catAxId}"/>
          <c:axId val="${valAxId}"/>
        </c:lineChart>`
      : `<c:barChart>
          <c:barDir val="col"/>
          <c:grouping val="clustered"/>
          <c:varyColors val="0"/>
          ${seriesXml}
          <c:axId val="${catAxId}"/>
          <c:axId val="${valAxId}"/>
        </c:barChart>`;

  const valTitleXml = chart.valueAxisTitle
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="es-MX" sz="1000" b="1"/><a:t>${escapeXml(chart.valueAxisTitle)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:lang val="es-MX"/>
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:title>
      <c:tx>
        <c:rich>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="es-MX" sz="1200" b="1"/><a:t>${escapeXml(chart.title)}</a:t></a:r></a:p>
        </c:rich>
      </c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      ${plotTypeXml}
      <c:catAx>
        <c:axId val="${catAxId}"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="${valAxId}"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="${valAxId}"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorGridlines/>
        ${valTitleXml}
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="${catAxId}"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
</c:chartSpace>`;
}

function renderDrawingXml(
  charts: readonly { spec: XlsxChartSpec; relId: string; id: number }[],
): string {
  const anchors = charts
    .map(
      ({ spec, relId, id }) => `<xdr:twoCellAnchor>
    <xdr:from><xdr:col>${spec.fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${spec.fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>${spec.toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${spec.toRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="${id}" name="Grafica ${id}"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${relId}"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`,
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  ${anchors}
</xdr:wsDr>`;
}

/**
 * Serializes sheets and optional native Excel charts into a standard OOXML (.xlsx) buffer.
 */
export function serializeXlsx(sheets: readonly XlsxSheet[]): Buffer {
  const entries: ZipEntry[] = [];
  const overrides: string[] = [
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
  ];

  const sheetDefsXml: string[] = [];
  const workbookRels: string[] = [];
  let drawingCounter = 0;
  let chartCounter = 0;

  sheets.forEach((sheet, idx) => {
    const sheetNum = idx + 1;
    const sheetPath = `xl/worksheets/sheet${sheetNum}.xml`;
    let drawingRelId: string | undefined;

    if (sheet.charts && sheet.charts.length > 0) {
      drawingCounter += 1;
      const drawingNum = drawingCounter;
      const drawingPath = `xl/drawings/drawing${drawingNum}.xml`;
      drawingRelId = 'rId1';

      const chartItems: { spec: XlsxChartSpec; relId: string; id: number }[] = [];
      const drawingRels: string[] = [];

      sheet.charts.forEach((spec, cIdx) => {
        chartCounter += 1;
        const chartNum = chartCounter;
        const relId = `rId${cIdx + 1}`;
        chartItems.push({ spec, relId, id: chartNum + 1 });
        drawingRels.push(
          `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${chartNum}.xml"/>`,
        );
        entries.push({
          name: `xl/charts/chart${chartNum}.xml`,
          data: Buffer.from(renderChartXml(spec), 'utf8'),
        });
        overrides.push(
          `<Override PartName="/xl/charts/chart${chartNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
        );
      });

      entries.push({
        name: drawingPath,
        data: Buffer.from(renderDrawingXml(chartItems), 'utf8'),
      });
      entries.push({
        name: `xl/drawings/_rels/drawing${drawingNum}.xml.rels`,
        data: Buffer.from(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawingRels.join('')}</Relationships>`,
          'utf8',
        ),
      });
      overrides.push(
        `<Override PartName="/${drawingPath}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
      );

      entries.push({
        name: `xl/worksheets/_rels/sheet${sheetNum}.xml.rels`,
        data: Buffer.from(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNum}.xml"/></Relationships>`,
          'utf8',
        ),
      });
    }

    entries.push({
      name: sheetPath,
      data: Buffer.from(renderWorksheetXml(sheet, drawingRelId), 'utf8'),
    });
    overrides.push(
      `<Override PartName="/${sheetPath}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    sheetDefsXml.push(
      `<sheet name="${escapeXml(sheet.name)}" sheetId="${sheetNum}" r:id="rId${sheetNum}"/>`,
    );
    workbookRels.push(
      `<Relationship Id="rId${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`,
    );
  });

  const stylesRelId = `rId${sheets.length + 1}`;
  workbookRels.push(
    `<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  );

  entries.push({
    name: 'xl/styles.xml',
    data: Buffer.from(renderStylesXml(), 'utf8'),
  });
  entries.push({
    name: 'xl/workbook.xml',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetDefsXml.join('')}</sheets></workbook>`,
      'utf8',
    ),
  });
  entries.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRels.join('')}</Relationships>`,
      'utf8',
    ),
  });
  entries.push({
    name: '_rels/.rels',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'utf8',
    ),
  });
  entries.push({
    name: '[Content_Types].xml',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`,
      'utf8',
    ),
  });

  return createZip(entries);
}
