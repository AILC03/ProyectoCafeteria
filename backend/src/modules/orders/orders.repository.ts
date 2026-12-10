import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import type { Principal, RoleName } from '../auth/auth.types.js';
import { forbidden, unauthorized } from '../auth/auth.tokens.js';
import type { Position } from '../../shared/http/pagination.js';
import type { PricedItem } from './orders.pricing.js';
import type { AdminOrdersFilters } from './orders.validation.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { visibleNumber } from '../../shared/database/visible-number.js';

const orderSelect = {
  id: true,
  folio: true,
  source: true,
  status: true,
  paymentMethod: true,
  totalCents: true,
  customerId: true,
  customerNameSnapshot: true,
  guestName: true,
  paymentExpiresAt: true,
  paidAt: true,
  readyAt: true,
  readyByEmployeeId: true,
  createdAt: true,
  order_item_orderId: {
    orderBy: { id: 'asc' },
    select: {
      id: true,
      productId: true,
      productNameSnapshot: true,
      basePriceCentsSnapshot: true,
      unitPriceCents: true,
      quantity: true,
      lineTotalCents: true,
      order_item_option_orderItemId: {
        orderBy: { id: 'asc' },
        select: {
          optionValueId: true,
          groupNameSnapshot: true,
          optionNameSnapshot: true,
          surchargeCentsSnapshot: true,
        },
      },
    },
  },
} as const satisfies Prisma.OrderSelect;
type OrderRecord = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;
export function orderDto(order: OrderRecord) {
  const { order_item_orderId, customerNameSnapshot, ...data } = order;
  return {
    ...data,
    customerName: customerNameSnapshot,
    items: order_item_orderId.map(
      ({
        order_item_option_orderItemId,
        productNameSnapshot,
        basePriceCentsSnapshot,
        ...item
      }) => ({
        ...item,
        productName: productNameSnapshot,
        basePriceCents: basePriceCentsSnapshot,
        options: order_item_option_orderItemId.map(
          ({ groupNameSnapshot, optionNameSnapshot, surchargeCentsSnapshot, ...option }) => ({
            ...option,
            groupName: groupNameSnapshot,
            optionName: optionNameSnapshot,
            surchargeCents: surchargeCentsSnapshot,
          }),
        ),
      }),
    ),
  };
}
export class OrdersTransaction {
  constructor(private tx: Prisma.TransactionClient) {}
  async actor(actor: Principal, now: Date): Promise<RoleName> {
    // Auth revocation/credential changes lock the user FOR UPDATE; mutations hold SHARE.
    await this.tx.$queryRaw`SELECT id FROM users WHERE id=${actor.userId} FOR SHARE`;
    await this.tx.$queryRaw`SELECT id FROM auth_sessions WHERE id=${actor.sessionId} FOR SHARE`;
    const session = await this.tx.authSession.findUnique({
      where: { id: actor.sessionId },
      select: {
        userId: true,
        revokedAt: true,
        absoluteExpiresAt: true,
        user: {
          select: {
            isActive: true,
            mustChangePin: true,
            accountType: true,
            role: { select: { name: true } },
          },
        },
      },
    });
    if (
      !session ||
      session.userId !== actor.userId ||
      session.revokedAt ||
      session.absoluteExpiresAt <= now ||
      !session.user.isActive
    )
      throw unauthorized();
    const { user } = session;
    if (user.mustChangePin) throw forbidden();
    if (
      user.accountType === 'CUSTOMER'
        ? user.role.name !== 'CLIENTE'
        : !['CAJERO', 'PREPARACION', 'ADMINISTRADOR', 'GERENTE'].includes(user.role.name)
    )
      throw forbidden();
    return user.role.name as RoleName;
  }
  async lockIdempotency(scope: string, actorKey: string, keyHash: string) {
    await this.tx
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`orders:${scope}:${actorKey}:${keyHash}`},0))`;
  }
  idempotency(scope: string, actorKey: string, keyHash: string) {
    return this.tx.idempotencyRecord.findUnique({
      where: { scope_actorKey_keyHash: { scope, actorKey, keyHash } },
    });
  }
  removeIdempotency(id: bigint) {
    return this.tx.idempotencyRecord.delete({ where: { id } });
  }
  saveIdempotency(data: Prisma.IdempotencyRecordUncheckedCreateInput) {
    return this.tx.idempotencyRecord.create({ data });
  }
  /**
   * Caja abierta del propio empleado; el POS no toma órdenes sin ella.
   * `FOR SHARE` serializa con el cierre (`FOR UPDATE`) de la misma sesión.
   */
  async activeCashSession(employeeId: bigint) {
    const [row] = await this.tx.$queryRaw<{ id: bigint }[]>`
      SELECT id FROM cash_sessions
      WHERE employee_id=${employeeId} AND closed_at IS NULL
      FOR SHARE`;
    return row ? this.tx.cashSession.findUnique({ where: { id: row.id } }) : null;
  }
  async lockCatalog() {
    await this.tx.$executeRaw`SELECT pg_advisory_xact_lock(2026,1)`;
  }
  /** Lectura compartida del horario; una pausa administrativa espera a las altas en curso. */
  async storeAcceptance() {
    const [settings] = await this.tx.$queryRaw<{ orders_paused: boolean }[]>`
      SELECT orders_paused FROM store_settings WHERE id=1 FOR SHARE`;
    return {
      paused: settings?.orders_paused ?? false,
      hours: await this.tx.storeHour.findMany({ orderBy: { dayOfWeek: 'asc' } }),
    };
  }
  products(ids: bigint[]) {
    return this.tx.product.findMany({
      where: { id: { in: ids } },
      include: {
        category: true,
        product_option_group_productId: {
          include: {
            optionGroup: true,
            product_option_value_productOptionGroupId: { include: { optionValue: true } },
          },
        },
      },
    });
  }
  async customer(identifier: string) {
    const where = {
      isActive: true,
      accountType: 'CUSTOMER' as const,
      role: { name: 'CLIENTE' },
      ...(identifier.startsWith('C') ? { customerNumber: identifier } : { phone: identifier }),
    };
    const found = await this.tx.user.findFirst({ where, select: { id: true } });
    if (!found) return null;
    await this.tx.$queryRaw`SELECT id FROM users WHERE id=${found.id} FOR SHARE`;
    return this.tx.user.findFirst({
      where: { ...where, id: found.id },
      select: { id: true, name: true, customerNumber: true, phone: true },
    });
  }
  async customerList(query?: string) {
    const customers = await this.tx.user.findMany({
      where: {
        isActive: true,
        accountType: 'CUSTOMER',
        role: { name: 'CLIENTE' },
        customerNumber: { not: null },
        phone: { not: null },
        ...(query ? { name: { contains: query, mode: 'insensitive' as const } } : {}),
      },
      select: { id: true, name: true, customerNumber: true, phone: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return customers.filter(
      (customer): customer is typeof customer & { customerNumber: string; phone: string } =>
        typeof customer.customerNumber === 'string' && typeof customer.phone === 'string',
    );
  }
  async customerName(id: bigint) {
    const user = await this.tx.user.findUnique({ where: { id }, select: { name: true } });
    return user?.name ?? null;
  }
  async create(data: {
    source: 'MOBILE' | 'CASHIER';
    paymentMethod: 'CASH' | 'STRIPE';
    customerId: bigint | null;
    customerNameSnapshot: string | null;
    createdByEmployeeId: bigint | null;
    guestName: string | null;
    totalCents: bigint;
    paymentExpiresAt: Date;
    createdAt: Date;
    cashQrTokenHash: string | null;
    items: PricedItem[];
  }) {
    const [reserved] = await this.tx.$queryRaw<
      { id: bigint }[]
    >`SELECT nextval(pg_get_serial_sequence('orders','id')) AS id`;
    if (!reserved) throw new Error('No order identity');
    const { items, ...fields } = data;
    return this.tx.order.create({
      data: {
        ...fields,
        id: reserved.id,
        folio: visibleNumber('A', reserved.id),
        order_item_orderId: {
          create: items.map(({ options, ...item }) => ({
            ...item,
            order_item_option_orderItemId: { create: options },
          })),
        },
      },
      select: orderSelect,
    });
  }
  async lockOrder(id: bigint) {
    await this.tx.$queryRaw`SELECT id FROM orders WHERE id=${id} FOR UPDATE`;
  }
  async hasSuccessfulCashPayment(id: bigint, totalCents: bigint) {
    return !!(await this.tx.payment.findFirst({
      where: {
        orderId: id,
        method: 'CASH',
        status: 'SUCCEEDED',
        amountCents: totalCents,
        confirmedAt: { not: null },
        currency: 'MXN',
        sale: { is: { orderId: id, totalCents } },
      },
      select: { id: true },
    }));
  }
  async hasSuccessfulStripePayment(id: bigint, totalCents: bigint) {
    return !!(await this.tx.payment.findFirst({
      where: {
        orderId: id,
        method: 'STRIPE',
        status: 'SUCCEEDED',
        amountCents: totalCents,
        currency: 'MXN',
        confirmedAt: { not: null },
        providerPaidAt: { not: null },
        sale: { is: { orderId: id, totalCents } },
      },
      select: { id: true },
    }));
  }
  get(id: bigint) {
    return this.tx.order.findUnique({ where: { id }, select: orderSelect });
  }
  cashQr(id: bigint) {
    return this.tx.order.findUnique({
      where: { id },
      select: {
        cashQrTokenHash: true,
        cashQrEncryptedPayload: true,
        cashQrKeyVersion: true,
        paymentExpiresAt: true,
      },
    });
  }
  checkoutSecret(id: bigint) {
    return this.tx.order.findUnique({
      where: { id },
      select: {
        checkoutTokenHash: true,
        checkoutEncryptedPayload: true,
        checkoutKeyVersion: true,
        paymentExpiresAt: true,
      },
    });
  }
  saveCheckoutSecret(id: bigint, tokenHash: string, encryptedPayload: string, keyVersion: string) {
    return this.tx.order.update({
      where: { id },
      data: {
        checkoutTokenHash: tokenHash,
        checkoutEncryptedPayload: encryptedPayload,
        checkoutKeyVersion: keyVersion,
      },
      select: { id: true },
    });
  }
  byCashQr(tokenHash: string) {
    return this.tx.order.findUnique({
      where: { cashQrTokenHash: tokenHash },
      select: { id: true },
    });
  }
  saveCashQr(id: bigint, tokenHash: string, encryptedPayload: string, keyVersion: string) {
    return this.tx.order.update({
      where: { id },
      data: {
        cashQrTokenHash: tokenHash,
        cashQrEncryptedPayload: encryptedPayload,
        cashQrKeyVersion: keyVersion,
      },
      select: { id: true },
    });
  }
  associate(id: bigint, customerId: bigint, customerName: string) {
    return this.tx.order.update({
      where: { id },
      data: { customerId, customerNameSnapshot: customerName, guestName: null },
      select: orderSelect,
    });
  }

  markReady(id: bigint, actorId: bigint, now: Date) {
    return this.tx.order.update({
      where: { id },
      data: { status: 'LISTO', readyAt: now, readyByEmployeeId: actorId },
      select: { id: true, folio: true, status: true, readyAt: true },
    });
  }
  audit(actorId: bigint, action: string, orderId: bigint, now: Date) {
    return this.tx.auditEvent.create({
      data: { actorId, action, reason: `Orden ${orderId}`, occurredAt: now },
    });
  }
  async adminList(filters: AdminOrdersFilters, limit: number, after?: Position) {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`created_at >= ${filters.from}::timestamptz`,
      Prisma.sql`created_at < ${filters.to}::timestamptz`,
    ];
    if (filters.status) conditions.push(Prisma.sql`status = ${filters.status}::"OrderStatus"`);
    if (filters.source) conditions.push(Prisma.sql`source = ${filters.source}::"OrderSource"`);
    if (filters.method)
      conditions.push(Prisma.sql`payment_method = ${filters.method}::"PaymentMethod"`);
    if (after)
      conditions.push(
        Prisma.sql`(created_at,id) < (${after.createdAt}::timestamptz,${BigInt(after.id)})`,
      );
    const rows = await this.tx.$queryRaw<
      {
        id: bigint;
        folio: string;
        source: 'MOBILE' | 'CASHIER';
        status: 'PENDIENTE_PAGO' | 'EN_PREPARACION' | 'LISTO' | 'EXPIRADA';
        paymentMethod: 'CASH' | 'STRIPE';
        totalCents: bigint;
        customerId: bigint | null;
        customerName: string | null;
        guestName: string | null;
        paymentExpiresAt: Date;
        paidAt: Date | null;
        readyAt: Date | null;
        createdAt: Date;
        positionTime: string;
      }[]
    >(Prisma.sql`
      SELECT id,folio,source,status,payment_method AS "paymentMethod",total_cents AS "totalCents",
        customer_id AS "customerId",customer_name_snapshot AS "customerName",guest_name AS "guestName",
        payment_expires_at AS "paymentExpiresAt",paid_at AS "paidAt",ready_at AS "readyAt",
        created_at AS "createdAt",
        to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "positionTime"
      FROM orders WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY created_at DESC,id DESC LIMIT ${limit + 1}`);
    return rows.map(({ positionTime, ...data }) => ({
      data,
      position: { id: data.id.toString(), createdAt: positionTime },
    }));
  }

  async kitchenHistory(limit: number, now: Date, after?: Position) {
    const from = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const rows = await this.tx.$queryRaw<{ id: bigint; positionTime: string }[]>(Prisma.sql`
      SELECT id, to_char(ready_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "positionTime"
      FROM orders WHERE status='LISTO' AND ready_at >= ${from} AND ready_at <= ${now}
      ${after ? Prisma.sql`AND (ready_at,id)<(${after.createdAt}::timestamptz,${BigInt(after.id)})` : Prisma.empty}
      ORDER BY ready_at DESC,id DESC LIMIT ${limit + 1}`);
    return Promise.all(
      rows.map(async (row) => {
        const order = await this.get(row.id);
        if (!order || !order.readyAt) throw new Error('Kitchen history order unavailable');
        return {
          position: { id: row.id.toString(), createdAt: row.positionTime },
          data: {
            id: order.id,
            folio: order.folio,
            customerName: order.customerNameSnapshot,
            guestName: order.guestName,
            readyAt: order.readyAt,
            items: order.order_item_orderId.map((item) => ({
              productName: item.productNameSnapshot,
              quantity: item.quantity,
              options: item.order_item_option_orderItemId.map((option) => ({
                groupName: option.groupNameSnapshot,
                optionName: option.optionNameSnapshot,
              })),
            })),
          },
        };
      }),
    );
  }
  preparationPart(id: bigint) {
    return this.tx.orderPreparationPart.findUnique({
      where: { id },
      select: { id: true, orderId: true, status: true, readyAt: true },
    });
  }
  async lockPreparationPart(id: bigint) {
    await this.tx.$queryRaw`SELECT id FROM order_preparation_parts WHERE id=${id} FOR UPDATE`;
  }
  readyPreparationPart(id: bigint, actorId: bigint, now: Date) {
    return this.tx.orderPreparationPart.update({
      where: { id },
      data: { status: 'READY', readyAt: now, readyByEmployeeId: actorId },
      select: { id: true, status: true, readyAt: true },
    });
  }
  pendingPreparationParts(orderId: bigint) {
    return this.tx.orderPreparationPart.count({
      where: { orderId, status: 'PENDING' },
    });
  }
  async preparationAreas() {
    return this.tx.$queryRaw<
      { id: string; name: string; pendingParts: string; pendingOrders: string }[]
    >(Prisma.sql`
      SELECT a.id::text AS id, a.name,
        COUNT(p.id) FILTER (WHERE p.status='PENDING')::text AS "pendingParts",
        COUNT(DISTINCT p.order_id) FILTER (WHERE p.status='PENDING')::text AS "pendingOrders"
      FROM preparation_areas a
      LEFT JOIN order_preparation_parts p ON p.area_id=a.id AND p.status='PENDING'
      WHERE a.is_active=true
      GROUP BY a.id,a.name
      ORDER BY lower(a.name),a.id`);
  }
  async preparationParts(areaId: bigint, limit: number, after?: Position) {
    const rows = await this.tx.$queryRaw<
      {
        id: bigint;
        orderId: bigint;
        folio: string;
        customerName: string | null;
        guestName: string | null;
        paidAt: string;
        createdAt: string;
        positionTime: string;
      }[]
    >(Prisma.sql`
      SELECT p.id,p.order_id AS "orderId",o.folio,o.customer_name_snapshot AS "customerName",
        o.guest_name AS "guestName",
        to_char(o.paid_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "paidAt",
        to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
        to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "positionTime"
      FROM order_preparation_parts p JOIN orders o ON o.id=p.order_id
      WHERE p.area_id=${areaId} AND p.status='PENDING' AND o.status='EN_PREPARACION'
      ${after ? Prisma.sql`AND (p.created_at,p.id)>(${after.createdAt}::timestamptz,${BigInt(after.id)})` : Prisma.empty}
      ORDER BY p.created_at,p.id LIMIT ${limit + 1}`);
    const itemRows = rows.length
      ? await this.tx.orderPreparationPartItem.findMany({
          where: { partId: { in: rows.map((row) => row.id) } },
          include: {
            orderItem: {
              select: {
                productNameSnapshot: true,
                quantity: true,
                order_item_option_orderItemId: {
                  orderBy: { id: 'asc' },
                  select: { groupNameSnapshot: true, optionNameSnapshot: true },
                },
              },
            },
          },
        })
      : [];
    return rows.map(({ positionTime, ...row }) => ({
      data: {
        ...row,
        id: row.id.toString(),
        orderId: row.orderId.toString(),
        status: 'PENDING' as const,
        items: itemRows
          .filter((item) => item.partId === row.id)
          .map((item) => ({
            orderItemId: item.orderItemId.toString(),
            productName: item.orderItem.productNameSnapshot,
            quantity: item.orderItem.quantity,
            options: item.orderItem.order_item_option_orderItemId.map((option) => ({
              groupName: option.groupNameSnapshot,
              optionName: option.optionNameSnapshot,
            })),
          })),
      },
      position: { id: row.id.toString(), createdAt: positionTime },
    }));
  }
  async preparation(limit: number, after?: Position) {
    const rows = await this.tx.$queryRaw<
      {
        id: bigint;
        folio: string;
        customerId: bigint | null;
        customerName: string | null;
        guestName: string | null;
        status: 'EN_PREPARACION';
        createdAt: Date;
        positionTime: string;
      }[]
    >(Prisma.sql`
      SELECT id,folio,customer_id AS "customerId",customer_name_snapshot AS "customerName",
        guest_name AS "guestName",status,created_at AS "createdAt",
        to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "positionTime"
      FROM orders WHERE status='EN_PREPARACION'
      ${after ? Prisma.sql`AND (created_at,id)>(${after.createdAt}::timestamptz,${BigInt(after.id)})` : Prisma.empty}
      ORDER BY created_at,id LIMIT ${limit + 1}`);
    return rows.map(({ positionTime, ...data }) => ({
      data,
      position: { id: data.id.toString(), createdAt: positionTime },
    }));
  }
}
export class OrdersRepository {
  constructor(private db: PrismaClient) {}
  async transaction<T>(fn: (tx: OrdersTransaction) => Promise<T>): Promise<T> {
    return withTransaction(this.db, (tx) => fn(new OrdersTransaction(tx)));
  }
}
export function purgeCashQrSecrets(db: PrismaClient, now = new Date()) {
  return db.order.updateMany({
    where: {
      cashQrEncryptedPayload: { not: null },
      createdAt: { lte: new Date(now.getTime() - 48 * 3600000) },
    },
    data: { cashQrEncryptedPayload: null, cashQrKeyVersion: null },
  });
}
