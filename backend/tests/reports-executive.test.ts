import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import {
  executiveReportExportQuery,
  executiveReportQuery,
  parseReportSections,
  resolveReportGranularity,
} from '../src/modules/sales/reports.validation.js';
import { buildExecutiveReportXlsx } from '../src/modules/sales/reports.xlsx.js';
import { buildExecutiveReportPdf } from '../src/modules/sales/reports.pdf.js';
import type { ExecutiveReportOverview } from '../src/modules/sales/reports.service.js';

const sampleOverview: ExecutiveReportOverview = {
  generatedAt: '2026-11-24T20:00:00.000Z',
  currency: 'MXN',
  period: {
    from: '2026-11-18T08:00:00.000Z',
    to: '2026-11-25T08:00:00.000Z',
    previousFrom: '2026-11-11T08:00:00.000Z',
    previousTo: '2026-11-18T08:00:00.000Z',
    timeZone: 'America/Tijuana',
  },
  filters: {
    method: null,
    source: null,
    categoryId: null,
    categoryName: null,
    productId: null,
    productName: null,
    cashierId: null,
    cashierName: null,
    granularity: 'day',
    compare: true,
  },
  kpis: {
    grossSalesCents: '450000',
    refundsCents: '15000',
    netSalesCents: '435000',
    ticketCount: '45',
    averageTicketCents: '10000',
    unitsSold: '92',
    avgPrepSeconds: 215,
    expiredOrdersCount: '3',
    totalOrdersCount: '48',
    abandonedRatePercent: '6.25',
    comparison: {
      grossSalesCents: { previous: '400000', change: '50000', changePercent: '12.50' },
      netSalesCents: { previous: '395000', change: '40000', changePercent: '10.13' },
      ticketCount: { previous: '40', change: '5', changePercent: '12.50' },
      averageTicketCents: { previous: '10000', change: '0', changePercent: '0.00' },
      unitsSold: { previous: '80', change: '12', changePercent: '15.00' },
    },
  },
  paymentMix: {
    cashCents: '270000',
    cashCount: '27',
    cashSharePercent: '60.00',
    stripeCents: '180000',
    stripeCount: '18',
    stripeSharePercent: '40.00',
  },
  sourceMix: {
    mobileCents: '135000',
    mobileCount: '15',
    mobileSharePercent: '30.00',
    cashierCents: '315000',
    cashierCount: '30',
    cashierSharePercent: '70.00',
  },
  series: {
    granularity: 'day',
    buckets: [
      {
        start: '2026-11-18T08:00:00.000Z',
        end: '2026-11-19T08:00:00.000Z',
        localStart: '2026-11-18T00:00:00-08:00',
        partial: false,
        totalCents: '200000',
        ticketCount: '20',
        unitsSold: '40',
        previousTotalCents: '180000',
        previousTicketCount: '18',
        previousUnitsSold: '35',
      },
      {
        start: '2026-11-19T08:00:00.000Z',
        end: '2026-11-20T08:00:00.000Z',
        localStart: '2026-11-19T00:00:00-08:00',
        partial: false,
        totalCents: '250000',
        ticketCount: '25',
        unitsSold: '52',
        previousTotalCents: '220000',
        previousTicketCount: '22',
        previousUnitsSold: '45',
      },
    ],
  },
  hourlyDistribution: Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    totalCents: hour === 9 ? '180000' : '0',
    ticketCount: hour === 9 ? '18' : '0',
    unitsSold: hour === 9 ? '36' : '0',
  })),
  weekdayDistribution: [
    { weekday: 0, label: 'Dom', totalCents: '50000', ticketCount: '5' },
    { weekday: 1, label: 'Lun', totalCents: '80000', ticketCount: '8' },
  ],
  topProducts: [
    {
      productId: '1',
      name: 'Latte Vainilla',
      categoryName: 'Bebidas Calientes',
      unitsSold: '50',
      totalCents: '300000',
      sharePercent: '66.67',
    },
    {
      productId: '2',
      name: 'Croissant de Mantequilla',
      categoryName: 'Panadería',
      unitsSold: '42',
      totalCents: '150000',
      sharePercent: '33.33',
    },
  ],
  noMovementProducts: [
    {
      productId: '9',
      name: 'Té Matcha Frío',
      categoryName: 'Bebidas Frías',
      isAvailable: true,
      basePriceCents: '6800',
    },
  ],
  categoryParticipation: [
    {
      categoryId: '1',
      name: 'Bebidas Calientes',
      isActive: true,
      unitsSold: '50',
      totalCents: '300000',
      ticketCount: '30',
      sharePercent: '66.67',
    },
    {
      categoryId: '2',
      name: 'Panadería',
      isActive: true,
      unitsSold: '42',
      totalCents: '150000',
      ticketCount: '20',
      sharePercent: '33.33',
    },
  ],
  cashierPerformance: [
    {
      cashierId: '2',
      cashierName: 'Ana López',
      ticketCount: '30',
      totalCents: '315000',
      cashCents: '270000',
      stripeCents: '45000',
      averageTicketCents: '10500',
      sharePercent: '70.00',
    },
  ],
  cashSessions: [
    {
      id: '10',
      employeeName: 'Ana López',
      closedByName: 'Ana López',
      openedAt: '2026-11-18T15:00:00Z',
      closedAt: '2026-11-18T23:00:00Z',
      openingAmountCents: '100000',
      expectedCashCents: '370000',
      countedCashCents: '370000',
      differenceCents: '0',
      exceptionalCloseReason: null,
    },
  ],
  recentSales: [
    {
      saleId: '101',
      saleNumber: 'VTA-00101',
      orderId: '501',
      folio: 'ORD-501',
      soldAtUtc: '2026-11-19T16:15:00Z',
      soldAtLocal: '2026-11-19 08:15',
      method: 'CASH',
      source: 'CASHIER',
      orderStatus: 'LISTO',
      cashierName: 'Ana López',
      customerName: 'Carlos Ruiz',
      totalCents: '12500',
      unitsSold: '2',
      ticketItems: '1 × Latte Vainilla, 1 × Croissant de Mantequilla',
    },
  ],
};

describe('Reportes ejecutivos — validación y generadores PDF / Excel', () => {
  it('valida filtros combinados y resuelve granularidad automática', () => {
    const parsed = executiveReportQuery.parse({
      from: '2026-11-18T08:00:00.000Z',
      to: '2026-11-25T08:00:00.000Z',
      method: 'CASH',
      source: 'CASHIER',
      categoryId: '3',
      cashierId: '2',
      compare: 'true',
    });
    expect(parsed.method).toBe('CASH');
    expect(parsed.source).toBe('CASHIER');
    expect(
      resolveReportGranularity(
        Date.parse('2026-11-18T08:00:00.000Z'),
        Date.parse('2026-11-25T08:00:00.000Z'),
      ),
    ).toBe('day');
    expect(
      resolveReportGranularity(
        Date.parse('2026-11-18T08:00:00.000Z'),
        Date.parse('2026-11-19T08:00:00.000Z'),
      ),
    ).toBe('hour');
  });

  it('parsea secciones personalizadas de exportación y rechaza campos extra', () => {
    const parsed = executiveReportExportQuery.parse({
      from: '2026-11-18T08:00:00.000Z',
      to: '2026-11-25T08:00:00.000Z',
      sections: 'resumen,ventas,caja',
      title: 'Reporte Semanal',
    });
    expect(parseReportSections(parsed.sections)).toEqual(['resumen', 'ventas', 'caja']);
    expect(() =>
      executiveReportQuery.parse({
        from: '2026-11-18T08:00:00.000Z',
        to: '2026-11-25T08:00:00.000Z',
        unknown: '1',
      }),
    ).toThrow();
  });

  it('genera un archivo Excel (.xlsx) multi-hoja válido con fórmulas', async () => {
    const buffer = await buildExecutiveReportXlsx(sampleOverview, {
      sections: ['resumen', 'serie', 'ventas', 'productos', 'categorias', 'caja'],
      title: 'Reporte Ejecutivo de Prueba',
      actorName: 'ADMINISTRADOR',
    });
    expect(buffer.length).toBeGreaterThan(5000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheetNames = wb.worksheets.map((ws) => ws.name);
    expect(sheetNames).toEqual([
      'Resumen Ejecutivo',
      'Serie de Ventas',
      'Detalle de Ventas',
      'Productos y Categorías',
      'Cajeros y Caja',
    ]);

    const seriesSheet = wb.getWorksheet('Serie de Ventas')!;
    const totalFormulaCell = seriesSheet.getCell('D7').value as { formula?: string };
    expect(totalFormulaCell.formula).toBe('SUM(D5:D6)');
  });

  it('genera un archivo PDF ejecutivo válido sin hojas en blanco extra', async () => {
    const buffer = await buildExecutiveReportPdf(sampleOverview, {
      sections: ['resumen', 'serie', 'ventas', 'productos', 'categorias', 'caja'],
      title: 'Reporte Ejecutivo de Prueba',
      actorName: 'ADMINISTRADOR',
    });
    expect(buffer.length).toBeGreaterThan(4000);
    const pdfText = buffer.toString('latin1');
    expect(pdfText.slice(0, 5)).toBe('%PDF-');
    expect(buffer.subarray(buffer.length - 10).toString('ascii')).toContain('%%EOF');
    const pageMatches = pdfText.match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pageMatches.length).toBe(2);
  });
});
