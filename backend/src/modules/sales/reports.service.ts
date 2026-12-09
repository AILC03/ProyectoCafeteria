import type { Principal } from '../auth/auth.types.js';
import { buildSalesSeriesBuckets, formatSharePercent } from './sales.service.js';
import { parseSalesSeriesInstant } from './sales.validation.js';
import {
  parseReportSections,
  resolveReportGranularity,
  type CashReportExportQuery,
  type CustomersReportQuery,
  type ExecutiveReportExportQuery,
  type ExecutiveReportQuery,
  type OrdersReportExportQuery,
  type ReportSection,
} from './reports.validation.js';
import {
  ReportsRepository,
  type CashReportExportFilters,
  type CustomersReportFilters,
  type ExecutiveReportFilters,
  type OrdersReportExportFilters,
  type ReportCashierRow,
  type ReportCashSessionRow,
  type ReportCategoryRow,
  type ReportFilterOptions,
  type ReportNoMovementRow,
  type ReportProductRow,
  type ReportSaleDetailRow,
} from './reports.repository.js';
import {
  buildCashReportXlsx,
  buildCustomersReportXlsx,
  buildExecutiveReportXlsx,
  buildOrdersReportXlsx,
  type CustomersReportData,
  type OrdersReportData,
} from './reports.xlsx.js';
import {
  buildCashReportPdf,
  buildCustomersReportPdf,
  buildExecutiveReportPdf,
  buildOrdersReportPdf,
} from './reports.pdf.js';

const TIJUANA_TIME_ZONE = 'America/Tijuana';

export type ReportComparisonMetric = {
  previous: string;
  change: string;
  changePercent: string | null;
};

export type ExecutiveReportOverview = {
  generatedAt: string;
  currency: 'MXN';
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    timeZone: 'America/Tijuana';
  };
  filters: {
    method: 'CASH' | 'STRIPE' | null;
    source: 'MOBILE' | 'CASHIER' | null;
    categoryId: string | null;
    categoryName: string | null;
    productId: string | null;
    productName: string | null;
    cashierId: string | null;
    cashierName: string | null;
    granularity: 'hour' | 'day';
    compare: boolean;
  };
  kpis: {
    grossSalesCents: string;
    refundsCents: string;
    netSalesCents: string;
    ticketCount: string;
    averageTicketCents: string;
    unitsSold: string;
    avgPrepSeconds: number | null;
    expiredOrdersCount: string;
    totalOrdersCount: string;
    abandonedRatePercent: string;
    comparison: {
      grossSalesCents: ReportComparisonMetric;
      netSalesCents: ReportComparisonMetric;
      ticketCount: ReportComparisonMetric;
      averageTicketCents: ReportComparisonMetric;
      unitsSold: ReportComparisonMetric;
    };
  };
  paymentMix: {
    cashCents: string;
    cashCount: string;
    cashSharePercent: string;
    stripeCents: string;
    stripeCount: string;
    stripeSharePercent: string;
  };
  sourceMix: {
    mobileCents: string;
    mobileCount: string;
    mobileSharePercent: string;
    cashierCents: string;
    cashierCount: string;
    cashierSharePercent: string;
  };
  series: {
    granularity: 'hour' | 'day';
    buckets: {
      start: string;
      end: string;
      localStart: string;
      partial: boolean;
      totalCents: string;
      ticketCount: string;
      unitsSold: string;
      previousTotalCents: string | null;
      previousTicketCount: string | null;
      previousUnitsSold: string | null;
    }[];
  };
  hourlyDistribution: {
    hour: number;
    label: string;
    totalCents: string;
    ticketCount: string;
    unitsSold: string;
  }[];
  weekdayDistribution: {
    weekday: number;
    label: string;
    totalCents: string;
    ticketCount: string;
  }[];
  topProducts: (ReportProductRow & { sharePercent: string })[];
  noMovementProducts: ReportNoMovementRow[];
  categoryParticipation: (ReportCategoryRow & { sharePercent: string })[];
  cashierPerformance: (ReportCashierRow & { averageTicketCents: string; sharePercent: string })[];
  cashSessions: ReportCashSessionRow[];
  recentSales: ReportSaleDetailRow[];
};

export type ExportedReportFile = {
  filename: string;
  body: Buffer;
};

const WEEKDAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n;
  return (numerator + denominator / 2n) / denominator;
}

function buildComparison(current: bigint, previous: bigint): ReportComparisonMetric {
  const change = current - previous;
  let changePercent: string | null = null;
  if (previous > 0n) {
    const negative = change < 0n;
    const scaled = roundedDivide((negative ? -change : change) * 10000n, previous);
    if (scaled === 0n) {
      changePercent = '0.00';
    } else {
      const whole = scaled / 100n;
      const fraction = (scaled % 100n).toString().padStart(2, '0');
      changePercent = `${negative ? '-' : ''}${whole}.${fraction}`;
    }
  }
  return {
    previous: previous.toString(),
    change: change.toString(),
    changePercent,
  };
}

function compactInstant(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export class ReportsService {
  constructor(
    private readonly repository: ReportsRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  filterOptions(actor: Principal): Promise<ReportFilterOptions> {
    return this.repository.filterOptions(actor);
  }

  private toRepoFilters(input: ExecutiveReportQuery): {
    fromMs: number;
    toMs: number;
    granularity: 'hour' | 'day';
    compare: boolean;
    filters: ExecutiveReportFilters;
    previousFilters: ExecutiveReportFilters;
  } {
    const fromMs = parseSalesSeriesInstant(input.from);
    const toMs = parseSalesSeriesInstant(input.to);
    const duration = toMs - fromMs;
    const granularity = resolveReportGranularity(fromMs, toMs, input.granularity);
    const compare = input.compare !== 'false';
    const base = {
      ...(input.method ? { method: input.method } : {}),
      ...(input.source ? { source: input.source } : {}),
      ...(input.categoryId ? { categoryId: BigInt(input.categoryId) } : {}),
      ...(input.productId ? { productId: BigInt(input.productId) } : {}),
      ...(input.cashierId ? { cashierId: BigInt(input.cashierId) } : {}),
    };
    return {
      fromMs,
      toMs,
      granularity,
      compare,
      filters: { from: new Date(fromMs), to: new Date(toMs), ...base },
      previousFilters: {
        from: new Date(fromMs - duration),
        to: new Date(fromMs),
        ...base,
      },
    };
  }

  async overview(
    actor: Principal,
    input: ExecutiveReportQuery,
    options: { salesLimit?: number; topProductsLimit?: number } = {},
  ): Promise<ExecutiveReportOverview> {
    const { fromMs, toMs, granularity, compare, filters, previousFilters } =
      this.toRepoFilters(input);
    const duration = toMs - fromMs;
    const currentBuckets = buildSalesSeriesBuckets(fromMs, toMs, granularity);
    const previousBuckets = compare
      ? currentBuckets.map((b) => ({
          effectiveFrom: new Date(b.effectiveFrom.getTime() - duration),
          effectiveTo: new Date(b.effectiveTo.getTime() - duration),
        }))
      : [];

    const [
      filterOpts,
      currentKpis,
      previousKpis,
      currentSeries,
      previousSeries,
      hourly,
      weekday,
      topProducts,
      noMovement,
      categories,
      cashiers,
      cashSessions,
      recentSales,
    ] = await Promise.all([
      this.repository.filterOptions(actor),
      this.repository.periodKpis(actor, filters),
      this.repository.periodKpis(actor, previousFilters),
      this.repository.seriesAggregates(actor, filters, currentBuckets),
      compare
        ? this.repository.seriesAggregates(actor, previousFilters, previousBuckets)
        : Promise.resolve([]),
      this.repository.hourlyDistribution(actor, filters),
      this.repository.weekdayDistribution(actor, filters),
      this.repository.topProducts(actor, filters, options.topProductsLimit ?? 15),
      this.repository.noMovementProducts(actor, filters, 100),
      this.repository.categoryParticipation(actor, filters),
      this.repository.cashierPerformance(actor, filters),
      this.repository.cashSessions(actor, filters),
      this.repository.salesDetail(actor, filters, options.salesLimit ?? 100),
    ]);

    const gross = BigInt(currentKpis.grossSalesCents);
    const refunds = BigInt(currentKpis.refundsCents);
    const net = gross >= refunds ? gross - refunds : 0n;
    const tickets = BigInt(currentKpis.ticketCount);
    const units = BigInt(currentKpis.unitsSold);
    const avgTicket = tickets > 0n ? roundedDivide(gross, tickets) : 0n;

    const prevGross = BigInt(previousKpis.grossSalesCents);
    const prevRefunds = BigInt(previousKpis.refundsCents);
    const prevNet = prevGross >= prevRefunds ? prevGross - prevRefunds : 0n;
    const prevTickets = BigInt(previousKpis.ticketCount);
    const prevUnits = BigInt(previousKpis.unitsSold);
    const prevAvgTicket = prevTickets > 0n ? roundedDivide(prevGross, prevTickets) : 0n;

    const expiredOrders = BigInt(currentKpis.expiredOrdersCount);
    const totalOrders = BigInt(currentKpis.totalOrdersCount);
    const abandonedRatePercent =
      totalOrders > 0n ? formatSharePercent(expiredOrders, totalOrders) : '0.00';

    const cashCents = BigInt(currentKpis.cashCents);
    const stripeCents = BigInt(currentKpis.stripeCents);
    const paymentTotal = cashCents + stripeCents;

    const mobileCents = BigInt(currentKpis.mobileCents);
    const cashierCents = BigInt(currentKpis.cashierCents);
    const sourceTotal = mobileCents + cashierCents;

    const totalProductsCents = topProducts.reduce((sum, p) => sum + BigInt(p.totalCents), 0n);
    const totalCategoriesCents = categories.reduce((sum, c) => sum + BigInt(c.totalCents), 0n);
    const totalCashiersCents = cashiers.reduce((sum, c) => sum + BigInt(c.totalCents), 0n);

    const categoryName =
      input.categoryId !== undefined
        ? (filterOpts.categories.find((c) => c.id === input.categoryId)?.name ?? null)
        : null;
    const productName =
      input.productId !== undefined
        ? (filterOpts.products.find((p) => p.id === input.productId)?.name ?? null)
        : null;
    const cashierName =
      input.cashierId !== undefined
        ? (filterOpts.cashiers.find((u) => u.id === input.cashierId)?.name ?? null)
        : null;

    return {
      generatedAt: this.now().toISOString(),
      currency: 'MXN',
      period: {
        from: filters.from.toISOString(),
        to: filters.to.toISOString(),
        previousFrom: previousFilters.from.toISOString(),
        previousTo: previousFilters.to.toISOString(),
        timeZone: TIJUANA_TIME_ZONE,
      },
      filters: {
        method: input.method ?? null,
        source: input.source ?? null,
        categoryId: input.categoryId ?? null,
        categoryName,
        productId: input.productId ?? null,
        productName,
        cashierId: input.cashierId ?? null,
        cashierName,
        granularity,
        compare,
      },
      kpis: {
        grossSalesCents: gross.toString(),
        refundsCents: refunds.toString(),
        netSalesCents: net.toString(),
        ticketCount: tickets.toString(),
        averageTicketCents: avgTicket.toString(),
        unitsSold: units.toString(),
        avgPrepSeconds:
          currentKpis.avgPrepSeconds !== null ? Number(currentKpis.avgPrepSeconds) : null,
        expiredOrdersCount: expiredOrders.toString(),
        totalOrdersCount: totalOrders.toString(),
        abandonedRatePercent,
        comparison: {
          grossSalesCents: buildComparison(gross, prevGross),
          netSalesCents: buildComparison(net, prevNet),
          ticketCount: buildComparison(tickets, prevTickets),
          averageTicketCents: buildComparison(avgTicket, prevAvgTicket),
          unitsSold: buildComparison(units, prevUnits),
        },
      },
      paymentMix: {
        cashCents: cashCents.toString(),
        cashCount: currentKpis.cashCount,
        cashSharePercent: paymentTotal > 0n ? formatSharePercent(cashCents, paymentTotal) : '0.00',
        stripeCents: stripeCents.toString(),
        stripeCount: currentKpis.stripeCount,
        stripeSharePercent:
          paymentTotal > 0n ? formatSharePercent(stripeCents, paymentTotal) : '0.00',
      },
      sourceMix: {
        mobileCents: mobileCents.toString(),
        mobileCount: currentKpis.mobileCount,
        mobileSharePercent:
          sourceTotal > 0n ? formatSharePercent(mobileCents, sourceTotal) : '0.00',
        cashierCents: cashierCents.toString(),
        cashierCount: currentKpis.cashierCount,
        cashierSharePercent:
          sourceTotal > 0n ? formatSharePercent(cashierCents, sourceTotal) : '0.00',
      },
      series: {
        granularity,
        buckets: currentBuckets.map((bucket, idx) => {
          const curr = currentSeries[idx] ?? { totalCents: '0', ticketCount: '0', unitsSold: '0' };
          const prev = previousSeries[idx];
          return {
            start: bucket.start.toISOString(),
            end: bucket.end.toISOString(),
            localStart: bucket.localStart,
            partial: bucket.partial,
            totalCents: curr.totalCents,
            ticketCount: curr.ticketCount,
            unitsSold: curr.unitsSold,
            previousTotalCents: prev ? prev.totalCents : null,
            previousTicketCount: prev ? prev.ticketCount : null,
            previousUnitsSold: prev ? prev.unitsSold : null,
          };
        }),
      },
      hourlyDistribution: hourly.map((row) => ({
        hour: row.hour,
        label: `${String(row.hour).padStart(2, '0')}:00`,
        totalCents: row.totalCents,
        ticketCount: row.ticketCount,
        unitsSold: row.unitsSold,
      })),
      weekdayDistribution: weekday.map((row) => ({
        weekday: row.weekday,
        label: WEEKDAY_LABELS[row.weekday] ?? String(row.weekday),
        totalCents: row.totalCents,
        ticketCount: row.ticketCount,
      })),
      topProducts: topProducts.map((item) => ({
        ...item,
        sharePercent:
          totalProductsCents > 0n
            ? formatSharePercent(BigInt(item.totalCents), totalProductsCents)
            : '0.00',
      })),
      noMovementProducts: noMovement,
      categoryParticipation: categories.map((item) => ({
        ...item,
        sharePercent:
          totalCategoriesCents > 0n
            ? formatSharePercent(BigInt(item.totalCents), totalCategoriesCents)
            : '0.00',
      })),
      cashierPerformance: cashiers.map((item) => {
        const cTickets = BigInt(item.ticketCount);
        const cTotal = BigInt(item.totalCents);
        return {
          ...item,
          averageTicketCents: cTickets > 0n ? roundedDivide(cTotal, cTickets).toString() : '0',
          sharePercent:
            totalCashiersCents > 0n ? formatSharePercent(cTotal, totalCashiersCents) : '0.00',
        };
      }),
      cashSessions,
      recentSales,
    };
  }

  async exportXlsx(
    actor: Principal,
    input: ExecutiveReportExportQuery,
  ): Promise<ExportedReportFile> {
    const sections: ReportSection[] = parseReportSections(input.sections);
    const data = await this.overview(actor, input, { salesLimit: 5000, topProductsLimit: 50 });
    const body = await buildExecutiveReportXlsx(data, {
      sections,
      title: input.title ?? 'Reporte Ejecutivo de Cafetería',
      actorName: actor.role ?? 'ADMINISTRADOR',
    });
    const from = new Date(data.period.from);
    const to = new Date(data.period.to);
    return {
      filename: `reporte-ejecutivo-${compactInstant(from)}-${compactInstant(to)}.xlsx`,
      body,
    };
  }

  async exportPdf(
    actor: Principal,
    input: ExecutiveReportExportQuery,
  ): Promise<ExportedReportFile> {
    const sections: ReportSection[] = parseReportSections(input.sections);
    const data = await this.overview(actor, input, { salesLimit: 500, topProductsLimit: 25 });
    const body = await buildExecutiveReportPdf(data, {
      sections,
      title: input.title ?? 'Reporte Ejecutivo de Cafetería',
      actorName: actor.role ?? 'ADMINISTRADOR',
    });
    const from = new Date(data.period.from);
    const to = new Date(data.period.to);
    return {
      filename: `reporte-ejecutivo-${compactInstant(from)}-${compactInstant(to)}.pdf`,
      body,
    };
  }

  async customersOverview(
    actor: Principal,
    input: CustomersReportQuery,
  ): Promise<CustomersReportData> {
    const from = new Date(parseSalesSeriesInstant(input.from));
    const to = new Date(parseSalesSeriesInstant(input.to));
    const filters: CustomersReportFilters = {
      from,
      to,
      ...(input.customerType ? { customerType: input.customerType } : {}),
      ...(input.source ? { source: input.source } : {}),
      ...(input.method ? { method: input.method } : {}),
      ...(input.search ? { search: input.search } : {}),
    };
    const [summary, ranking, dailyActivity] = await Promise.all([
      this.repository.customersSummary(actor, filters),
      this.repository.customersRanking(actor, filters, 150),
      this.repository.customersDailyActivity(actor, filters),
    ]);

    const active = BigInt(summary.activeCustomersInPeriod);
    const repeat = BigInt(summary.repeatCustomersInPeriod);
    const regTotal = BigInt(summary.registeredTotalCents);
    const avgSpend = active > 0n ? roundedDivide(regTotal, active) : 0n;
    const repeatRatePercent = active > 0n ? formatSharePercent(repeat, active) : '0.00';

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      generatedAt: this.now().toISOString(),
      filters: {
        customerType: input.customerType ?? null,
        source: input.source ?? null,
        method: input.method ?? null,
        search: input.search ?? null,
      },
      summary: {
        ...summary,
        averageCustomerSpendCents: avgSpend.toString(),
        repeatRatePercent,
      },
      ranking,
      dailyActivity,
    };
  }

  async exportCustomersXlsx(
    actor: Principal,
    input: CustomersReportQuery,
  ): Promise<ExportedReportFile> {
    const data = await this.customersOverview(actor, input);
    const body = await buildCustomersReportXlsx(data, actor.role ?? 'ADMINISTRADOR');
    return {
      filename: `reporte-clientes-${compactInstant(new Date(data.period.from))}-${compactInstant(new Date(data.period.to))}.xlsx`,
      body,
    };
  }

  async exportCustomersPdf(
    actor: Principal,
    input: CustomersReportQuery,
  ): Promise<ExportedReportFile> {
    const data = await this.customersOverview(actor, input);
    const body = await buildCustomersReportPdf(data, actor.role ?? 'ADMINISTRADOR');
    return {
      filename: `reporte-clientes-${compactInstant(new Date(data.period.from))}-${compactInstant(new Date(data.period.to))}.pdf`,
      body,
    };
  }

  async ordersOverview(
    actor: Principal,
    input: OrdersReportExportQuery,
  ): Promise<OrdersReportData> {
    const from = new Date(parseSalesSeriesInstant(input.from));
    const to = new Date(parseSalesSeriesInstant(input.to));
    const filters: OrdersReportExportFilters = {
      from,
      to,
      ...(input.status ? { status: input.status } : {}),
      ...(input.source ? { source: input.source } : {}),
      ...(input.method ? { method: input.method } : {}),
    };
    const rows = await this.repository.ordersForReport(actor, filters, 2000);
    let readyCount = 0;
    let prepCount = 0;
    let pendingCount = 0;
    let expiredCount = 0;
    let totalCents = 0n;
    let prepSum = 0;
    let prepSamples = 0;
    for (const r of rows) {
      totalCents += BigInt(r.totalCents);
      if (r.status === 'LISTO') readyCount++;
      else if (r.status === 'EN_PREPARACION') prepCount++;
      else if (r.status === 'PENDIENTE_PAGO') pendingCount++;
      else if (r.status === 'EXPIRADA') expiredCount++;
      if (r.prepSeconds !== null) {
        prepSum += Number(r.prepSeconds);
        prepSamples++;
      }
    }
    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      generatedAt: this.now().toISOString(),
      filters: {
        status: input.status ?? null,
        source: input.source ?? null,
        method: input.method ?? null,
      },
      summary: {
        totalOrders: rows.length,
        readyCount,
        prepCount,
        pendingCount,
        expiredCount,
        totalCents: totalCents.toString(),
        avgPrepSeconds: prepSamples > 0 ? Math.round(prepSum / prepSamples) : null,
      },
      rows,
    };
  }

  async exportOrdersXlsx(
    actor: Principal,
    input: OrdersReportExportQuery,
  ): Promise<ExportedReportFile> {
    const data = await this.ordersOverview(actor, input);
    const body = await buildOrdersReportXlsx(data, actor.role ?? 'ADMINISTRADOR');
    return {
      filename: `reporte-pedidos-${compactInstant(new Date(data.period.from))}-${compactInstant(new Date(data.period.to))}.xlsx`,
      body,
    };
  }

  async exportOrdersPdf(
    actor: Principal,
    input: OrdersReportExportQuery,
  ): Promise<ExportedReportFile> {
    const data = await this.ordersOverview(actor, input);
    const body = await buildOrdersReportPdf(data, actor.role ?? 'ADMINISTRADOR');
    return {
      filename: `reporte-pedidos-${compactInstant(new Date(data.period.from))}-${compactInstant(new Date(data.period.to))}.pdf`,
      body,
    };
  }

  async exportCashXlsx(
    actor: Principal,
    input: CashReportExportQuery,
  ): Promise<ExportedReportFile> {
    const from = new Date(parseSalesSeriesInstant(input.from));
    const to = new Date(parseSalesSeriesInstant(input.to));
    const filters: CashReportExportFilters = {
      from,
      to,
      ...(input.status ? { status: input.status } : {}),
      ...(input.difference ? { difference: input.difference } : {}),
    };
    const sessions = await this.repository.cashSessionsFiltered(actor, filters);
    const body = await buildCashReportXlsx(
      sessions,
      { from: from.toISOString(), to: to.toISOString() },
      this.now().toISOString(),
      actor.role ?? 'ADMINISTRADOR',
    );
    return {
      filename: `reporte-caja-${compactInstant(from)}-${compactInstant(to)}.xlsx`,
      body,
    };
  }

  async exportCashPdf(actor: Principal, input: CashReportExportQuery): Promise<ExportedReportFile> {
    const from = new Date(parseSalesSeriesInstant(input.from));
    const to = new Date(parseSalesSeriesInstant(input.to));
    const filters: CashReportExportFilters = {
      from,
      to,
      ...(input.status ? { status: input.status } : {}),
      ...(input.difference ? { difference: input.difference } : {}),
    };
    const sessions = await this.repository.cashSessionsFiltered(actor, filters);
    const body = await buildCashReportPdf(
      sessions,
      { from: from.toISOString(), to: to.toISOString() },
      this.now().toISOString(),
      actor.role ?? 'ADMINISTRADOR',
    );
    return {
      filename: `reporte-caja-${compactInstant(from)}-${compactInstant(to)}.pdf`,
      body,
    };
  }

  workspaceCatalogs(actor: Principal) {
    return this.repository.workspaceCatalogs(actor);
  }
}
