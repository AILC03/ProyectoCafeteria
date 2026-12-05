import { describe, expect, it } from 'vitest';
import { buildSeriesXlsx, type SeriesExportItem } from '../src/modules/sales/sales.export.js';

function listZipEntries(buf: Buffer): string[] {
  const names: string[] = [];
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    names.push(buf.subarray(nameStart, nameStart + nameLen).toString('utf8'));
    offset = nameStart + nameLen + extraLen + compressedSize;
  }
  return names;
}

describe('buildSeriesXlsx', () => {
  const items: SeriesExportItem[] = [
    {
      start: '2026-11-04T08:00:00.000Z',
      end: '2026-11-04T09:00:00.000Z',
      localStart: '2026-11-04T00:00:00-08:00',
      effectiveFrom: '2026-11-04T08:00:00.000Z',
      effectiveTo: '2026-11-04T09:00:00.000Z',
      partial: false,
      totalCents: '0',
      ticketCount: '0',
      unitsSold: '0',
    },
    {
      start: '2026-11-04T16:00:00.000Z',
      end: '2026-11-04T17:00:00.000Z',
      localStart: '2026-11-04T08:00:00-08:00',
      effectiveFrom: '2026-11-04T16:00:00.000Z',
      effectiveTo: '2026-11-04T17:00:00.000Z',
      partial: false,
      totalCents: '11000',
      ticketCount: '2',
      unitsSold: '2',
    },
  ];

  it('generates a valid .xlsx zip with summary, detail sheet, and two native charts', () => {
    const file = buildSeriesXlsx(
      { from: new Date('2026-11-04T08:00:00.000Z'), to: new Date('2026-12-04T08:00:00.000Z') },
      undefined,
      '2026-12-04T01:08:06.044Z',
      'hour',
      items,
    );

    expect(file.filename).toBe(
      'dashboard-sales-series-20261104T080000Z-20261204T080000Z-hour-all.xlsx',
    );
    expect(file.body.subarray(0, 4).toString('binary')).toBe('PK\x03\x04');

    const entries = listZipEntries(file.body);
    expect(entries).toContain('[Content_Types].xml');
    expect(entries).toContain('_rels/.rels');
    expect(entries).toContain('xl/workbook.xml');
    expect(entries).toContain('xl/styles.xml');
    expect(entries).toContain('xl/worksheets/sheet1.xml');
    expect(entries).toContain('xl/worksheets/sheet2.xml');
    expect(entries).toContain('xl/drawings/drawing1.xml');
    expect(entries).toContain('xl/charts/chart1.xml');
    expect(entries).toContain('xl/charts/chart2.xml');
  });
});
