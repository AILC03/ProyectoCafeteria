import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { OrdersTransaction } from '../orders/orders.repository.js';
import { forbidden } from '../auth/auth.tokens.js';
import type { Principal } from '../auth/auth.types.js';

export type ExecutiveReportFilters = {
  from: Date;
  to: Date;
  method?: 'CASH' | 'STRIPE';
  source?: 'MOBILE' | 'CASHIER';
  categoryId?: bigint;
  productId?: bigint;
  cashierId?: bigint;
};

export type ReportFilterOptions = {
  categories: { id: string; name: string; isActive: boolean }[];
  products: { id: string; name: string; categoryId: string; isAvailable: boolean }[];
  cashiers: { id: string; name: string; role: string }[];
};

export type PeriodKpiRow = {
  grossSalesCents: string;
  refundsCents: string;
  ticketCount: string;
  unitsSold: string;
  avgPrepSeconds: string | null;
  expiredOrdersCount: string;
  totalOrdersCount: string;
  cashCents: string;
  cashCount: string;
  stripeCents: string;
  stripeCount: string;
  mobileCents: string;
  mobileCount: string;
  cashierCents: string;
  cashierCount: string;
};

export type HourlyDistributionRow = {
  hour: number;
  totalCents: string;
  ticketCount: string;
  unitsSold: string;
};

export type WeekdayDistributionRow = {
  weekday: number;
  totalCents: string;
  ticketCount: string;
};

export type ReportProductRow = {
  productId: string;
  name: string;
  categoryName: string;
  unitsSold: string;
  totalCents: string;
};

export type ReportNoMovementRow = {
  productId: string;
  name: string;
  categoryName: string;
  isAvailable: boolean;
  basePriceCents: string;
};

export type ReportCategoryRow = {
  categoryId: string;
  name: string;
  isActive: boolean;
  unitsSold: string;
  totalCents: string;
  ticketCount: string;
};

export type ReportCashierRow = {
  cashierId: string;
  cashierName: string;
  ticketCount: string;
  totalCents: string;
  cashCents: string;
  stripeCents: string;
};

export type ReportCashSessionRow = {
  id: string;
  employeeName: string;
  closedByName: string | null;
  openedAt: string;
  closedAt: string | null;
  openingAmountCents: string;
  expectedCashCents: string | null;
  countedCashCents: string | null;
  differenceCents: string | null;
  exceptionalCloseReason: string | null;
};

export type ReportSaleDetailRow = {
  saleId: string;
  saleNumber: string;
  orderId: string;
  folio: string;
  soldAtUtc: string;
  soldAtLocal: string;
  method: 'CASH' | 'STRIPE';
  source: 'MOBILE' | 'CASHIER';
  orderStatus: string;
  cashierName: string;
  customerName: string;
  totalCents: string;
  unitsSold: string;
  ticketItems: string;
};

export type CustomersReportFilters = {
  from: Date;
  to: Date;
  customerType?: 'registered' | 'guest';
  source?: 'MOBILE' | 'CASHIER';
  method?: 'CASH' | 'STRIPE';
  search?: string;
};

export type CustomerSummaryRow = {
  totalRegisteredCustomers: string;
  newCustomersInPeriod: string;
  activeCustomersInPeriod: string;
  repeatCustomersInPeriod: string;
  registeredOrdersCount: string;
  registeredTotalCents: string;
  guestOrdersCount: string;
  guestTotalCents: string;
};

export type CustomerRankingRow = {
  customerId: string | null;
  customerNumber: string | null;
  customerName: string;
  customerType: 'registered' | 'guest';
  ordersCount: string;
  unitsSold: string;
  totalCents: string;
  lastOrderAt: string;
  preferredMethod: string;
};

export type CustomerDailyActivityRow = {
  day: string;
  newRegistrations: string;
  activeCustomers: string;
  totalCents: string;
};

export type OrdersReportExportFilters = {
  from: Date;
  to: Date;
  status?: 'PENDIENTE_PAGO' | 'EN_PREPARACION' | 'LISTO' | 'EXPIRADA';
  source?: 'MOBILE' | 'CASHIER';
  method?: 'CASH' | 'STRIPE';
};

export type OrderReportRow = {
  orderId: string;
  folio: string;
  createdAtLocal: string;
  status: string;
  source: string;
  paymentMethod: string;
  customerName: string;
  totalCents: string;
  prepSeconds: string | null;
};

export type CashReportExportFilters = {
  from: Date;
  to: Date;
  status?: 'OPEN' | 'CLOSED';
  difference?: 'WITH_DIFFERENCE' | 'SHORTAGE' | 'SURPLUS' | 'NONE';
};

export type SeriesBucketBounds = {
  effectiveFrom: Date;
  effectiveTo: Date;
};

export type SeriesBucketAggregate = {
  totalCents: string;
  ticketCount: string;
  unitsSold: string;
};

export class ReportsRepository {
  constructor(private db: PrismaClient) {}

  private read<T>(actor: Principal, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    return withTransaction(this.db, async (tx) => {
      const role = await new OrdersTransaction(tx).actor(actor, new Date());
      if (role !== 'ADMINISTRADOR') throw forbidden();
      return fn(tx);
    });
  }

  /** Devuelve las listas de opciones activas para los selectores de filtros. */
  async filterOptions(actor: Principal): Promise<ReportFilterOptions> {
    return this.read(actor, async (tx) => {
      const [categories, products, cashiers] = await Promise.all([
        tx.category.findMany({
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, isActive: true },
        }),
        tx.product.findMany({
          where: { deletedAt: null },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, categoryId: true, isAvailable: true },
        }),
        tx.user.findMany({
          where: { accountType: 'STAFF' },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, role: { select: { name: true } } },
        }),
      ]);
      return {
        categories: categories.map((c) => ({
          id: c.id.toString(),
          name: c.name,
          isActive: c.isActive,
        })),
        products: products.map((p) => ({
          id: p.id.toString(),
          name: p.name,
          categoryId: p.categoryId.toString(),
          isAvailable: p.isAvailable,
        })),
        cashiers: cashiers.map((u) => ({
          id: u.id.toString(),
          name: u.name,
          role: u.role.name,
        })),
      };
    });
  }

  private itemFilterSql(filters: ExecutiveReportFilters) {
    return Prisma.sql`
      ${filters.categoryId !== undefined ? Prisma.sql`AND pr.category_id = ${filters.categoryId}` : Prisma.empty}
      ${filters.productId !== undefined ? Prisma.sql`AND oi.product_id = ${filters.productId}` : Prisma.empty}
    `;
  }

  private saleFilterSql(filters: ExecutiveReportFilters) {
    const hasItemFilter = filters.categoryId !== undefined || filters.productId !== undefined;
    return Prisma.sql`
      s.sold_at >= ${filters.from}::timestamptz
      AND s.sold_at < ${filters.to}::timestamptz
      ${filters.method ? Prisma.sql`AND p.method::text = ${filters.method}` : Prisma.empty}
      ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
      ${filters.cashierId !== undefined ? Prisma.sql`AND COALESCE(p.cashier_id, o.created_by_employee_id) = ${filters.cashierId}` : Prisma.empty}
      ${
        hasItemFilter
          ? Prisma.sql`AND EXISTS (
              SELECT 1 FROM order_items oi_f
              JOIN products pr_f ON pr_f.id = oi_f.product_id
              WHERE oi_f.order_id = s.order_id
              ${filters.categoryId !== undefined ? Prisma.sql`AND pr_f.category_id = ${filters.categoryId}` : Prisma.empty}
              ${filters.productId !== undefined ? Prisma.sql`AND oi_f.product_id = ${filters.productId}` : Prisma.empty}
            )`
          : Prisma.empty
      }
    `;
  }

  private scopedSalesCte(filters: ExecutiveReportFilters) {
    const hasItemFilter = filters.categoryId !== undefined || filters.productId !== undefined;
    return Prisma.sql`
      scoped_sales AS (
        SELECT
          s.id AS sale_id,
          s.sale_number,
          s.order_id,
          s.payment_id,
          s.sold_at,
          p.method,
          o.source,
          o.status AS order_status,
          o.folio,
          o.paid_at,
          o.ready_at,
          COALESCE(p.cashier_id, o.created_by_employee_id) AS staff_id,
          COALESCE(o.customer_name_snapshot, o.guest_name, 'Mostrador') AS customer_name,
          ${
            hasItemFilter
              ? Prisma.sql`COALESCE((
                  SELECT SUM(oi_m.line_total_cents)::bigint
                  FROM order_items oi_m
                  JOIN products pr_m ON pr_m.id = oi_m.product_id
                  WHERE oi_m.order_id = s.order_id
                  ${filters.categoryId !== undefined ? Prisma.sql`AND pr_m.category_id = ${filters.categoryId}` : Prisma.empty}
                  ${filters.productId !== undefined ? Prisma.sql`AND oi_m.product_id = ${filters.productId}` : Prisma.empty}
                ), 0)::bigint`
              : Prisma.sql`s.total_cents`
          } AS effective_cents,
          COALESCE((
            SELECT SUM(oi_u.quantity)::bigint
            FROM order_items oi_u
            JOIN products pr_u ON pr_u.id = oi_u.product_id
            WHERE oi_u.order_id = s.order_id
            ${filters.categoryId !== undefined ? Prisma.sql`AND pr_u.category_id = ${filters.categoryId}` : Prisma.empty}
            ${filters.productId !== undefined ? Prisma.sql`AND oi_u.product_id = ${filters.productId}` : Prisma.empty}
          ), 0)::bigint AS effective_units
        FROM sales s
        JOIN payments p ON p.id = s.payment_id
        JOIN orders o ON o.id = s.order_id
        WHERE ${this.saleFilterSql(filters)}
      )
    `;
  }

  async periodKpis(actor: Principal, filters: ExecutiveReportFilters): Promise<PeriodKpiRow> {
    return this.read(actor, async (tx) => {
      const [row] = await tx.$queryRaw<PeriodKpiRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)},
        period_refunds AS (
          SELECT COALESCE(SUM(r.amount_cents), 0)::bigint AS refunds_cents
          FROM refunds r
          JOIN scoped_sales ss ON ss.payment_id = r.payment_id
          WHERE r.status = 'SUCCEEDED'
        ),
        period_orders AS (
          SELECT
            COUNT(*)::bigint AS total_orders,
            COUNT(*) FILTER (WHERE o.status = 'EXPIRADA')::bigint AS expired_orders
          FROM orders o
          WHERE o.created_at >= ${filters.from}::timestamptz
            AND o.created_at < ${filters.to}::timestamptz
            ${filters.method ? Prisma.sql`AND o.payment_method::text = ${filters.method}` : Prisma.empty}
            ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
            ${filters.cashierId !== undefined ? Prisma.sql`AND o.created_by_employee_id = ${filters.cashierId}` : Prisma.empty}
        )
        SELECT
          COALESCE(SUM(ss.effective_cents), 0)::text AS "grossSalesCents",
          (SELECT refunds_cents::text FROM period_refunds) AS "refundsCents",
          COUNT(ss.sale_id)::text AS "ticketCount",
          COALESCE(SUM(ss.effective_units), 0)::text AS "unitsSold",
          ROUND(AVG(EXTRACT(EPOCH FROM (ss.ready_at - ss.paid_at))) FILTER (
            WHERE ss.ready_at IS NOT NULL AND ss.paid_at IS NOT NULL AND ss.ready_at >= ss.paid_at
          ))::text AS "avgPrepSeconds",
          (SELECT expired_orders::text FROM period_orders) AS "expiredOrdersCount",
          (SELECT total_orders::text FROM period_orders) AS "totalOrdersCount",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.method = 'CASH'), 0)::text AS "cashCents",
          COUNT(ss.sale_id) FILTER (WHERE ss.method = 'CASH')::text AS "cashCount",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.method = 'STRIPE'), 0)::text AS "stripeCents",
          COUNT(ss.sale_id) FILTER (WHERE ss.method = 'STRIPE')::text AS "stripeCount",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.source = 'MOBILE'), 0)::text AS "mobileCents",
          COUNT(ss.sale_id) FILTER (WHERE ss.source = 'MOBILE')::text AS "mobileCount",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.source = 'CASHIER'), 0)::text AS "cashierCents",
          COUNT(ss.sale_id) FILTER (WHERE ss.source = 'CASHIER')::text AS "cashierCount"
        FROM scoped_sales ss
      `);
      return row!;
    });
  }

  async seriesAggregates(
    actor: Principal,
    filters: ExecutiveReportFilters,
    buckets: SeriesBucketBounds[],
  ): Promise<SeriesBucketAggregate[]> {
    const bucketValues = Prisma.join(
      buckets.map(
        (b, index) =>
          Prisma.sql`(${index}::int, ${b.effectiveFrom}::timestamptz, ${b.effectiveTo}::timestamptz)`,
      ),
    );
    return this.read(actor, async (tx) => {
      const rows = await tx.$queryRaw<
        { idx: number; totalCents: string; ticketCount: string; unitsSold: string }[]
      >(Prisma.sql`
        WITH buckets(idx, effective_from, effective_to) AS (VALUES ${bucketValues}),
        ${this.scopedSalesCte(filters)}
        SELECT
          b.idx::int AS idx,
          COALESCE(SUM(ss.effective_cents), 0)::text AS "totalCents",
          COUNT(ss.sale_id)::text AS "ticketCount",
          COALESCE(SUM(ss.effective_units), 0)::text AS "unitsSold"
        FROM buckets b
        LEFT JOIN scoped_sales ss
          ON ss.sold_at >= b.effective_from AND ss.sold_at < b.effective_to
        GROUP BY b.idx
        ORDER BY b.idx
      `);
      const byIndex = new Map(rows.map((r) => [r.idx, r]));
      return buckets.map((_, idx) => {
        const row = byIndex.get(idx);
        return {
          totalCents: row?.totalCents ?? '0',
          ticketCount: row?.ticketCount ?? '0',
          unitsSold: row?.unitsSold ?? '0',
        };
      });
    });
  }

  async hourlyDistribution(
    actor: Principal,
    filters: ExecutiveReportFilters,
  ): Promise<HourlyDistributionRow[]> {
    return this.read(actor, async (tx) => {
      const rows = await tx.$queryRaw<HourlyDistributionRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)},
        hours AS (SELECT generate_series(0, 23) AS h)
        SELECT
          hours.h::int AS hour,
          COALESCE(SUM(ss.effective_cents), 0)::text AS "totalCents",
          COUNT(ss.sale_id)::text AS "ticketCount",
          COALESCE(SUM(ss.effective_units), 0)::text AS "unitsSold"
        FROM hours
        LEFT JOIN scoped_sales ss
          ON EXTRACT(HOUR FROM (ss.sold_at AT TIME ZONE 'America/Tijuana'))::int = hours.h
        GROUP BY hours.h
        ORDER BY hours.h
      `);
      return rows;
    });
  }

  async weekdayDistribution(
    actor: Principal,
    filters: ExecutiveReportFilters,
  ): Promise<WeekdayDistributionRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<WeekdayDistributionRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)},
        days AS (SELECT generate_series(0, 6) AS d)
        SELECT
          days.d::int AS weekday,
          COALESCE(SUM(ss.effective_cents), 0)::text AS "totalCents",
          COUNT(ss.sale_id)::text AS "ticketCount"
        FROM days
        LEFT JOIN scoped_sales ss
          ON EXTRACT(DOW FROM (ss.sold_at AT TIME ZONE 'America/Tijuana'))::int = days.d
        GROUP BY days.d
        ORDER BY days.d
      `);
    });
  }

  async topProducts(
    actor: Principal,
    filters: ExecutiveReportFilters,
    limit = 15,
  ): Promise<ReportProductRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportProductRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)}
        SELECT
          oi.product_id::text AS "productId",
          COALESCE(CASE WHEN pr.deleted_at IS NULL THEN pr.name ELSE MAX(oi.product_name_snapshot) END, MAX(oi.product_name_snapshot)) AS name,
          COALESCE(c.name, 'Sin categoría') AS "categoryName",
          SUM(oi.quantity)::text AS "unitsSold",
          SUM(oi.line_total_cents)::text AS "totalCents"
        FROM scoped_sales ss
        JOIN order_items oi ON oi.order_id = ss.order_id
        JOIN products pr ON pr.id = oi.product_id
        LEFT JOIN categories c ON c.id = pr.category_id
        WHERE TRUE ${this.itemFilterSql(filters)}
        GROUP BY oi.product_id, pr.deleted_at, pr.name, c.name
        HAVING SUM(oi.quantity) > 0
        ORDER BY SUM(oi.line_total_cents) DESC, SUM(oi.quantity) DESC, oi.product_id ASC
        LIMIT ${limit}
      `);
    });
  }

  async noMovementProducts(
    actor: Principal,
    filters: ExecutiveReportFilters,
    limit = 100,
  ): Promise<ReportNoMovementRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportNoMovementRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)},
        sold_products AS (
          SELECT DISTINCT oi.product_id
          FROM scoped_sales ss
          JOIN order_items oi ON oi.order_id = ss.order_id
        )
        SELECT
          pr.id::text AS "productId",
          pr.name,
          c.name AS "categoryName",
          pr.is_available AS "isAvailable",
          pr.base_price_cents::text AS "basePriceCents"
        FROM products pr
        JOIN categories c ON c.id = pr.category_id
        WHERE pr.deleted_at IS NULL
          AND c.deleted_at IS NULL
          AND c.is_active = TRUE
          AND pr.created_at < ${filters.to}::timestamptz
          ${filters.categoryId !== undefined ? Prisma.sql`AND pr.category_id = ${filters.categoryId}` : Prisma.empty}
          ${filters.productId !== undefined ? Prisma.sql`AND pr.id = ${filters.productId}` : Prisma.empty}
          AND NOT EXISTS (SELECT 1 FROM sold_products sp WHERE sp.product_id = pr.id)
        ORDER BY c.name ASC, pr.name ASC
        LIMIT ${limit}
      `);
    });
  }

  async categoryParticipation(
    actor: Principal,
    filters: ExecutiveReportFilters,
  ): Promise<ReportCategoryRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportCategoryRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)}
        SELECT
          c.id::text AS "categoryId",
          c.name,
          c.is_active AS "isActive",
          COALESCE(SUM(oi.quantity), 0)::text AS "unitsSold",
          COALESCE(SUM(oi.line_total_cents), 0)::text AS "totalCents",
          COUNT(DISTINCT ss.sale_id)::text AS "ticketCount"
        FROM scoped_sales ss
        JOIN order_items oi ON oi.order_id = ss.order_id
        JOIN products pr ON pr.id = oi.product_id
        JOIN categories c ON c.id = pr.category_id
        WHERE TRUE ${this.itemFilterSql(filters)}
        GROUP BY c.id, c.name, c.is_active
        HAVING SUM(oi.quantity) > 0
        ORDER BY SUM(oi.line_total_cents) DESC, c.name ASC
      `);
    });
  }

  async cashierPerformance(
    actor: Principal,
    filters: ExecutiveReportFilters,
  ): Promise<ReportCashierRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportCashierRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)}
        SELECT
          COALESCE(u.id::text, '0') AS "cashierId",
          COALESCE(u.name, 'Autoservicio / App Móvil') AS "cashierName",
          COUNT(ss.sale_id)::text AS "ticketCount",
          COALESCE(SUM(ss.effective_cents), 0)::text AS "totalCents",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.method = 'CASH'), 0)::text AS "cashCents",
          COALESCE(SUM(ss.effective_cents) FILTER (WHERE ss.method = 'STRIPE'), 0)::text AS "stripeCents"
        FROM scoped_sales ss
        LEFT JOIN users u ON u.id = ss.staff_id
        GROUP BY u.id, u.name
        ORDER BY SUM(ss.effective_cents) DESC, COUNT(ss.sale_id) DESC
      `);
    });
  }

  async cashSessions(
    actor: Principal,
    filters: ExecutiveReportFilters,
  ): Promise<ReportCashSessionRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportCashSessionRow[]>(Prisma.sql`
        SELECT
          cs.id::text AS id,
          owner.name AS "employeeName",
          closer.name AS "closedByName",
          to_char(cs.opened_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "openedAt",
          CASE WHEN cs.closed_at IS NOT NULL
            THEN to_char(cs.closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
            ELSE NULL
          END AS "closedAt",
          cs.opening_amount_cents::text AS "openingAmountCents",
          cs.expected_cash_cents::text AS "expectedCashCents",
          cs.counted_cash_cents::text AS "countedCashCents",
          cs.difference_cents::text AS "differenceCents",
          cs.exceptional_close_reason AS "exceptionalCloseReason"
        FROM cash_sessions cs
        JOIN users owner ON owner.id = cs.employee_id
        LEFT JOIN users closer ON closer.id = cs.closed_by_employee_id
        WHERE cs.opened_at < ${filters.to}::timestamptz
          AND (cs.closed_at IS NULL OR cs.closed_at >= ${filters.from}::timestamptz)
          ${filters.cashierId !== undefined ? Prisma.sql`AND cs.employee_id = ${filters.cashierId}` : Prisma.empty}
        ORDER BY cs.opened_at DESC
        LIMIT 200
      `);
    });
  }

  async salesDetail(
    actor: Principal,
    filters: ExecutiveReportFilters,
    limit = 100,
  ): Promise<ReportSaleDetailRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportSaleDetailRow[]>(Prisma.sql`
        WITH ${this.scopedSalesCte(filters)}
        SELECT
          ss.sale_id::text AS "saleId",
          ss.sale_number AS "saleNumber",
          ss.order_id::text AS "orderId",
          ss.folio,
          to_char(ss.sold_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "soldAtUtc",
          to_char(ss.sold_at AT TIME ZONE 'America/Tijuana', 'YYYY-MM-DD HH24:MI') AS "soldAtLocal",
          ss.method::text AS method,
          ss.source::text AS source,
          ss.order_status::text AS "orderStatus",
          COALESCE(u.name, 'App Móvil') AS "cashierName",
          ss.customer_name AS "customerName",
          ss.effective_cents::text AS "totalCents",
          ss.effective_units::text AS "unitsSold",
          COALESCE((
            SELECT string_agg(
              oi.quantity::text || ' × ' || oi.product_name_snapshot,
              ', ' ORDER BY oi.id
            )
            FROM order_items oi
            JOIN products pr ON pr.id = oi.product_id
            WHERE oi.order_id = ss.order_id
            ${this.itemFilterSql(filters)}
          ), '') AS "ticketItems"
        FROM scoped_sales ss
        LEFT JOIN users u ON u.id = ss.staff_id
        ORDER BY ss.sold_at DESC, ss.sale_id DESC
        LIMIT ${limit}
      `);
    });
  }

  async customersSummary(
    actor: Principal,
    filters: CustomersReportFilters,
  ): Promise<CustomerSummaryRow> {
    return this.read(actor, async (tx) => {
      const [row] = await tx.$queryRaw<CustomerSummaryRow[]>(Prisma.sql`
        WITH filtered_sales AS (
          SELECT
            s.id AS sale_id,
            s.total_cents,
            o.customer_id,
            o.source,
            p.method
          FROM sales s
          JOIN payments p ON p.id = s.payment_id
          JOIN orders o ON o.id = s.order_id
          WHERE s.sold_at >= ${filters.from}::timestamptz
            AND s.sold_at < ${filters.to}::timestamptz
            ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
            ${filters.method ? Prisma.sql`AND p.method::text = ${filters.method}` : Prisma.empty}
        ),
        customer_counts AS (
          SELECT customer_id, COUNT(*)::bigint AS cnt
          FROM filtered_sales
          WHERE customer_id IS NOT NULL
          GROUP BY customer_id
        )
        SELECT
          (SELECT COUNT(*)::text FROM users WHERE account_type = 'CUSTOMER') AS "totalRegisteredCustomers",
          (SELECT COUNT(*)::text FROM users WHERE account_type = 'CUSTOMER' AND created_at >= ${filters.from}::timestamptz AND created_at < ${filters.to}::timestamptz) AS "newCustomersInPeriod",
          (SELECT COUNT(*)::text FROM customer_counts) AS "activeCustomersInPeriod",
          (SELECT COUNT(*)::text FROM customer_counts WHERE cnt > 1) AS "repeatCustomersInPeriod",
          COALESCE(COUNT(fs.sale_id) FILTER (WHERE fs.customer_id IS NOT NULL), 0)::text AS "registeredOrdersCount",
          COALESCE(SUM(fs.total_cents) FILTER (WHERE fs.customer_id IS NOT NULL), 0)::text AS "registeredTotalCents",
          COALESCE(COUNT(fs.sale_id) FILTER (WHERE fs.customer_id IS NULL), 0)::text AS "guestOrdersCount",
          COALESCE(SUM(fs.total_cents) FILTER (WHERE fs.customer_id IS NULL), 0)::text AS "guestTotalCents"
        FROM filtered_sales fs
      `);
      return row!;
    });
  }

  async customersRanking(
    actor: Principal,
    filters: CustomersReportFilters,
    limit = 100,
  ): Promise<CustomerRankingRow[]> {
    const searchLike = filters.search ? `%${filters.search}%` : null;
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<CustomerRankingRow[]>(Prisma.sql`
        WITH filtered_sales AS (
          SELECT
            s.id AS sale_id,
            s.order_id,
            s.total_cents,
            s.sold_at,
            p.method::text AS method,
            o.customer_id,
            COALESCE(u.name, o.customer_name_snapshot, o.guest_name, 'Cliente Mostrador') AS display_name,
            u.customer_number,
            CASE WHEN o.customer_id IS NOT NULL THEN 'registered' ELSE 'guest' END AS customer_type
          FROM sales s
          JOIN payments p ON p.id = s.payment_id
          JOIN orders o ON o.id = s.order_id
          LEFT JOIN users u ON u.id = o.customer_id
          WHERE s.sold_at >= ${filters.from}::timestamptz
            AND s.sold_at < ${filters.to}::timestamptz
            ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
            ${filters.method ? Prisma.sql`AND p.method::text = ${filters.method}` : Prisma.empty}
            ${
              filters.customerType === 'registered'
                ? Prisma.sql`AND o.customer_id IS NOT NULL`
                : filters.customerType === 'guest'
                  ? Prisma.sql`AND o.customer_id IS NULL`
                  : Prisma.empty
            }
        ),
        sale_units AS (
          SELECT fs.sale_id, COALESCE(SUM(oi.quantity), 0)::bigint AS units
          FROM filtered_sales fs
          JOIN order_items oi ON oi.order_id = fs.order_id
          GROUP BY fs.sale_id
        )
        SELECT
          fs.customer_id::text AS "customerId",
          fs.customer_number AS "customerNumber",
          MAX(fs.display_name) AS "customerName",
          fs.customer_type AS "customerType",
          COUNT(fs.sale_id)::text AS "ordersCount",
          COALESCE(SUM(su.units), 0)::text AS "unitsSold",
          COALESCE(SUM(fs.total_cents), 0)::text AS "totalCents",
          to_char(MAX(fs.sold_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "lastOrderAt",
          CASE
            WHEN COUNT(*) FILTER (WHERE fs.method = 'CASH') >= COUNT(*) FILTER (WHERE fs.method = 'STRIPE')
            THEN 'Efectivo'
            ELSE 'Tarjeta'
          END AS "preferredMethod"
        FROM filtered_sales fs
        LEFT JOIN sale_units su ON su.sale_id = fs.sale_id
        WHERE TRUE
          ${
            searchLike
              ? Prisma.sql`AND (fs.display_name ILIKE ${searchLike} OR COALESCE(fs.customer_number, '') ILIKE ${searchLike})`
              : Prisma.empty
          }
        GROUP BY fs.customer_id, fs.customer_number, fs.customer_type,
          CASE WHEN fs.customer_id IS NULL THEN fs.display_name ELSE '' END
        ORDER BY SUM(fs.total_cents) DESC, COUNT(fs.sale_id) DESC
        LIMIT ${limit}
      `);
    });
  }

  async customersDailyActivity(
    actor: Principal,
    filters: CustomersReportFilters,
  ): Promise<CustomerDailyActivityRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<CustomerDailyActivityRow[]>(Prisma.sql`
        WITH days AS (
          SELECT generate_series(
            date_trunc('day', ${filters.from}::timestamptz AT TIME ZONE 'America/Tijuana'),
            date_trunc('day', (${filters.to}::timestamptz - interval '1 millisecond') AT TIME ZONE 'America/Tijuana'),
            interval '1 day'
          )::date AS d
        ),
        regs AS (
          SELECT date_trunc('day', created_at AT TIME ZONE 'America/Tijuana')::date AS d, COUNT(*)::bigint AS cnt
          FROM users
          WHERE account_type = 'CUSTOMER'
            AND created_at >= ${filters.from}::timestamptz
            AND created_at < ${filters.to}::timestamptz
          GROUP BY 1
        ),
        sales_by_day AS (
          SELECT
            date_trunc('day', s.sold_at AT TIME ZONE 'America/Tijuana')::date AS d,
            COUNT(DISTINCT COALESCE(o.customer_id::text, o.guest_name, s.id::text))::bigint AS active_cnt,
            COALESCE(SUM(s.total_cents), 0)::bigint AS total_cents
          FROM sales s
          JOIN payments p ON p.id = s.payment_id
          JOIN orders o ON o.id = s.order_id
          WHERE s.sold_at >= ${filters.from}::timestamptz
            AND s.sold_at < ${filters.to}::timestamptz
            ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
            ${filters.method ? Prisma.sql`AND p.method::text = ${filters.method}` : Prisma.empty}
            ${
              filters.customerType === 'registered'
                ? Prisma.sql`AND o.customer_id IS NOT NULL`
                : filters.customerType === 'guest'
                  ? Prisma.sql`AND o.customer_id IS NULL`
                  : Prisma.empty
            }
          GROUP BY 1
        )
        SELECT
          to_char(days.d, 'YYYY-MM-DD') AS day,
          COALESCE(r.cnt, 0)::text AS "newRegistrations",
          COALESCE(sd.active_cnt, 0)::text AS "activeCustomers",
          COALESCE(sd.total_cents, 0)::text AS "totalCents"
        FROM days
        LEFT JOIN regs r ON r.d = days.d
        LEFT JOIN sales_by_day sd ON sd.d = days.d
        ORDER BY days.d ASC
      `);
    });
  }

  async ordersForReport(
    actor: Principal,
    filters: OrdersReportExportFilters,
    limit = 2000,
  ): Promise<OrderReportRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<OrderReportRow[]>(Prisma.sql`
        SELECT
          o.id::text AS "orderId",
          o.folio,
          to_char(o.created_at AT TIME ZONE 'America/Tijuana', 'YYYY-MM-DD HH24:MI') AS "createdAtLocal",
          o.status::text AS status,
          o.source::text AS source,
          o.payment_method::text AS "paymentMethod",
          COALESCE(o.customer_name_snapshot, o.guest_name, 'Mostrador') AS "customerName",
          o.total_cents::text AS "totalCents",
          CASE WHEN o.ready_at IS NOT NULL AND o.paid_at IS NOT NULL AND o.ready_at >= o.paid_at
            THEN ROUND(EXTRACT(EPOCH FROM (o.ready_at - o.paid_at)))::text
            ELSE NULL
          END AS "prepSeconds"
        FROM orders o
        WHERE o.created_at >= ${filters.from}::timestamptz
          AND o.created_at < ${filters.to}::timestamptz
          ${filters.status ? Prisma.sql`AND o.status::text = ${filters.status}` : Prisma.empty}
          ${filters.source ? Prisma.sql`AND o.source::text = ${filters.source}` : Prisma.empty}
          ${filters.method ? Prisma.sql`AND o.payment_method::text = ${filters.method}` : Prisma.empty}
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT ${limit}
      `);
    });
  }

  async cashSessionsFiltered(
    actor: Principal,
    filters: CashReportExportFilters,
  ): Promise<ReportCashSessionRow[]> {
    return this.read(actor, async (tx) => {
      return tx.$queryRaw<ReportCashSessionRow[]>(Prisma.sql`
        SELECT
          cs.id::text AS id,
          owner.name AS "employeeName",
          closer.name AS "closedByName",
          to_char(cs.opened_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "openedAt",
          CASE WHEN cs.closed_at IS NOT NULL
            THEN to_char(cs.closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
            ELSE NULL
          END AS "closedAt",
          cs.opening_amount_cents::text AS "openingAmountCents",
          cs.expected_cash_cents::text AS "expectedCashCents",
          cs.counted_cash_cents::text AS "countedCashCents",
          cs.difference_cents::text AS "differenceCents",
          cs.exceptional_close_reason AS "exceptionalCloseReason"
        FROM cash_sessions cs
        JOIN users owner ON owner.id = cs.employee_id
        LEFT JOIN users closer ON closer.id = cs.closed_by_employee_id
        WHERE cs.opened_at < ${filters.to}::timestamptz
          AND (cs.closed_at IS NULL OR cs.closed_at >= ${filters.from}::timestamptz)
          ${
            filters.status === 'OPEN'
              ? Prisma.sql`AND cs.closed_at IS NULL`
              : filters.status === 'CLOSED'
                ? Prisma.sql`AND cs.closed_at IS NOT NULL`
                : Prisma.empty
          }
          ${
            filters.difference === 'WITH_DIFFERENCE'
              ? Prisma.sql`AND cs.difference_cents IS NOT NULL AND cs.difference_cents <> 0`
              : filters.difference === 'SHORTAGE'
                ? Prisma.sql`AND cs.difference_cents < 0`
                : filters.difference === 'SURPLUS'
                  ? Prisma.sql`AND cs.difference_cents > 0`
                  : filters.difference === 'NONE'
                    ? Prisma.sql`AND cs.difference_cents = 0`
                    : Prisma.empty
          }
        ORDER BY cs.opened_at DESC
        LIMIT 500
      `);
    });
  }

  async workspaceCatalogs(actor: Principal) {
    return this.read(actor, async (tx) => {
      const [categories, products, customers, staff, cashSessions, orders, sales] =
        await Promise.all([
          tx.$queryRaw<
            {
              id: string;
              name: string;
              isActive: boolean;
              createdAt: string;
              productCount: string;
            }[]
          >(Prisma.sql`
            SELECT
              c.id::text AS id,
              c.name,
              c.is_active AS "isActive",
              to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt",
              COUNT(p.id) FILTER (WHERE p.deleted_at IS NULL)::text AS "productCount"
            FROM categories c
            LEFT JOIN products p ON p.category_id = c.id
            WHERE c.deleted_at IS NULL
            GROUP BY c.id, c.name, c.is_active, c.created_at
            ORDER BY c.name ASC
          `),
          tx.$queryRaw<
            {
              id: string;
              name: string;
              categoryId: string;
              categoryName: string;
              basePriceCents: string;
              isAvailable: boolean;
              createdAt: string;
            }[]
          >(Prisma.sql`
            SELECT
              p.id::text AS id,
              p.name,
              p.category_id::text AS "categoryId",
              COALESCE(c.name, 'Sin categoría') AS "categoryName",
              p.base_price_cents::text AS "basePriceCents",
              p.is_available AS "isAvailable",
              to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id
            WHERE p.deleted_at IS NULL
            ORDER BY p.name ASC
          `),
          tx.$queryRaw<
            {
              id: string;
              name: string;
              customerNumber: string | null;
              phone: string | null;
              isActive: boolean;
              createdAt: string;
            }[]
          >(Prisma.sql`
            SELECT
              id::text AS id,
              name,
              customer_number AS "customerNumber",
              phone,
              is_active AS "isActive",
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
            FROM users
            WHERE account_type = 'CUSTOMER'
            ORDER BY created_at DESC
            LIMIT 2000
          `),
          tx.$queryRaw<
            {
              id: string;
              name: string;
              username: string | null;
              role: string;
              isActive: boolean;
              createdAt: string;
            }[]
          >(Prisma.sql`
            SELECT
              u.id::text AS id,
              u.name,
              u.username,
              r.name AS role,
              u.is_active AS "isActive",
              to_char(u.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt"
            FROM users u
            JOIN roles r ON r.id = u.role_id
            WHERE u.account_type = 'STAFF'
            ORDER BY u.name ASC
          `),
          tx.$queryRaw<ReportCashSessionRow[]>(Prisma.sql`
            SELECT
              cs.id::text AS id,
              owner.name AS "employeeName",
              closer.name AS "closedByName",
              to_char(cs.opened_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "openedAt",
              CASE WHEN cs.closed_at IS NOT NULL
                THEN to_char(cs.closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
                ELSE NULL
              END AS "closedAt",
              cs.opening_amount_cents::text AS "openingAmountCents",
              cs.expected_cash_cents::text AS "expectedCashCents",
              cs.counted_cash_cents::text AS "countedCashCents",
              cs.difference_cents::text AS "differenceCents",
              cs.exceptional_close_reason AS "exceptionalCloseReason"
            FROM cash_sessions cs
            JOIN users owner ON owner.id = cs.employee_id
            LEFT JOIN users closer ON closer.id = cs.closed_by_employee_id
            ORDER BY cs.opened_at DESC
            LIMIT 1000
          `),
          tx.$queryRaw<
            {
              id: string;
              folio: string;
              status: string;
              source: string;
              paymentMethod: string;
              totalCents: string;
              customerId: string | null;
              customerName: string;
              staffId: string | null;
              staffName: string;
              createdAt: string;
              prepSeconds: string | null;
            }[]
          >(Prisma.sql`
            SELECT
              o.id::text AS id,
              o.folio,
              o.status::text AS status,
              o.source::text AS source,
              o.payment_method::text AS "paymentMethod",
              o.total_cents::text AS "totalCents",
              o.customer_id::text AS "customerId",
              COALESCE(cu.name, o.customer_name_snapshot, o.guest_name, 'Mostrador') AS "customerName",
              o.created_by_employee_id::text AS "staffId",
              COALESCE(st.name, 'App Móvil') AS "staffName",
              to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "createdAt",
              CASE WHEN o.ready_at IS NOT NULL AND o.paid_at IS NOT NULL AND o.ready_at >= o.paid_at
                THEN ROUND(EXTRACT(EPOCH FROM (o.ready_at - o.paid_at)))::text
                ELSE NULL
              END AS "prepSeconds"
            FROM orders o
            LEFT JOIN users cu ON cu.id = o.customer_id
            LEFT JOIN users st ON st.id = o.created_by_employee_id
            ORDER BY o.created_at DESC
            LIMIT 3000
          `),
          tx.$queryRaw<
            {
              id: string;
              saleNumber: string;
              orderId: string;
              folio: string;
              soldAt: string;
              method: string;
              source: string;
              orderStatus: string;
              totalCents: string;
              unitsSold: string;
              customerId: string | null;
              customerName: string;
              cashierId: string | null;
              cashierName: string;
              ticketItems: string;
              items: {
                productId: string;
                categoryId: string;
                quantity: number;
                lineTotalCents: string;
              }[];
            }[]
          >(Prisma.sql`
            SELECT
              s.id::text AS id,
              s.sale_number AS "saleNumber",
              s.order_id::text AS "orderId",
              o.folio,
              to_char(s.sold_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "soldAt",
              p.method::text AS method,
              o.source::text AS source,
              o.status::text AS "orderStatus",
              s.total_cents::text AS "totalCents",
              COALESCE((SELECT SUM(oi.quantity)::text FROM order_items oi WHERE oi.order_id = s.order_id), '0') AS "unitsSold",
              o.customer_id::text AS "customerId",
              COALESCE(cu.name, o.customer_name_snapshot, o.guest_name, 'Mostrador') AS "customerName",
              COALESCE(p.cashier_id, o.created_by_employee_id)::text AS "cashierId",
              COALESCE(st.name, 'App Móvil') AS "cashierName",
              COALESCE((
                SELECT string_agg(oi.quantity::text || ' × ' || oi.product_name_snapshot, ', ' ORDER BY oi.id)
                FROM order_items oi WHERE oi.order_id = s.order_id
              ), '') AS "ticketItems",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'productId', oi.product_id::text,
                  'categoryId', COALESCE(pr.category_id::text, ''),
                  'quantity', oi.quantity,
                  'lineTotalCents', oi.line_total_cents::text
                ))
                FROM order_items oi
                LEFT JOIN products pr ON pr.id = oi.product_id
                WHERE oi.order_id = s.order_id
              ), '[]'::json) AS items
            FROM sales s
            JOIN payments p ON p.id = s.payment_id
            JOIN orders o ON o.id = s.order_id
            LEFT JOIN users cu ON cu.id = o.customer_id
            LEFT JOIN users st ON st.id = COALESCE(p.cashier_id, o.created_by_employee_id)
            ORDER BY s.sold_at DESC
            LIMIT 3000
          `),
        ]);

      return { categories, products, customers, staff, cashSessions, orders, sales };
    });
  }
}
