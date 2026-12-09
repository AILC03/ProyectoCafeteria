import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { HttpProblem, invalidInput, notFound, unavailable } from '../../shared/http/problem.js';
import { jsonValue } from '../../shared/http/serialization.js';
import { decodeCursor, paginate } from '../../shared/http/pagination.js';
import type { Principal, RoleName } from '../auth/auth.types.js';
import { forbidden, opaque } from '../auth/auth.tokens.js';
import { OrdersRepository, orderDto, type OrdersTransaction } from './orders.repository.js';
import type { TicketCipher } from '../tickets/tickets.cipher.js';
import { orderConflict, priceOrder } from './orders.pricing.js';
import type { AdminOrdersQuery, CustomerSelection, OrderInput } from './orders.validation.js';
import type { PreparationPartsQuery } from './preparation.validation.js';

const digest = (input: string) => createHash('sha256').update(input).digest('hex');
function canonical(input: unknown): string {
  if (Array.isArray(input)) return `[${input.map(canonical).join(',')}]`;
  if (input && typeof input === 'object')
    return `{${Object.entries(input)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${JSON.stringify(key)}:${canonical(value)}`)
      .join(',')}}`;
  return JSON.stringify(input);
}
const staff = (role: RoleName) => ['CAJERO', 'ADMINISTRADOR'].includes(role);
export class OrdersService {
  constructor(
    readonly repository: OrdersRepository,
    readonly now: () => Date = () => new Date(),
    readonly cashQrCipher?: TicketCipher,
    readonly checkoutCipher?: TicketCipher,
  ) {}
  private async cashQrDto(tx: OrdersTransaction, id: bigint) {
    const secret = await tx.cashQr(id);
    if (!this.cashQrCipher || !secret?.cashQrEncryptedPayload || !secret.cashQrKeyVersion)
      throw unavailable();
    const token = this.cashQrCipher.open(
      secret.cashQrEncryptedPayload,
      id,
      secret.cashQrKeyVersion,
    );
    if (digest(token) !== secret.cashQrTokenHash) throw unavailable();
    return {
      purpose: 'CASH_PAYMENT',
      token,
      qrPayload: `cafeteria:cash:${token}`,
      expiresAt: secret.paymentExpiresAt,
    };
  }
  private async creationResponse(
    tx: OrdersTransaction,
    response: Prisma.JsonValue | null,
    id: bigint | null,
    withQr: boolean | undefined,
    withCheckout?: boolean,
  ) {
    if (!withQr && !withCheckout) return response;
    if (!id || !response || typeof response !== 'object' || Array.isArray(response))
      throw unavailable();
    if (withCheckout) {
      const secret = await tx.checkoutSecret(id);
      if (!this.checkoutCipher || !secret?.checkoutEncryptedPayload || !secret.checkoutKeyVersion)
        throw unavailable();
      const token = this.checkoutCipher.open(
        secret.checkoutEncryptedPayload,
        id,
        secret.checkoutKeyVersion,
      );
      if (digest(token) !== secret.checkoutTokenHash) throw unavailable();
      return jsonValue({
        ...response,
        checkout: { purpose: 'STRIPE_CHECKOUT', token, expiresAt: secret.paymentExpiresAt },
      });
    }
    return jsonValue({ ...response, cashQr: await this.cashQrDto(tx, id) });
  }
  private requireCashPending(order: NonNullable<Awaited<ReturnType<OrdersTransaction['get']>>>) {
    if (
      order.paymentMethod !== 'CASH' ||
      order.status !== 'PENDIENTE_PAGO' ||
      order.paidAt ||
      order.paymentExpiresAt <= this.now()
    )
      throw orderConflict('Orden no cobrable en efectivo');
  }
  issueCashQr(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      if (!staff(await tx.actor(actor, this.now()))) throw forbidden();
      await tx.lockOrder(id);
      const order = await tx.get(id);
      if (!order) throw notFound();
      this.requireCashPending(order);
      const secret = await tx.cashQr(id);
      if (!secret?.cashQrEncryptedPayload) {
        if (!this.cashQrCipher) throw unavailable();
        const token = opaque();
        await tx.saveCashQr(
          id,
          digest(token),
          this.cashQrCipher.seal(token, id),
          this.cashQrCipher.version,
        );
        await tx.audit(actor.userId, 'ORDER_CASH_QR_ISSUED', id, this.now());
      }
      const result = { data: await this.cashQrDto(tx, id) };
      this.requireCashPending(order);
      return result;
    });
  }
  scanCashQr(actor: Principal, token: string) {
    return this.repository.transaction(async (tx) => {
      if (!staff(await tx.actor(actor, this.now()))) throw forbidden();
      const hash = digest(token),
        found = await tx.byCashQr(hash);
      if (!found) throw notFound();
      await tx.lockOrder(found.id);
      const order = await tx.get(found.id),
        secret = await tx.cashQr(found.id);
      if (!order || secret?.cashQrTokenHash !== hash || !secret.cashQrEncryptedPayload)
        throw notFound();
      this.requireCashPending(order);
      return {
        data: {
          orderId: order.id,
          orderFolio: order.folio,
          totalCents: order.totalCents,
          paymentExpiresAt: order.paymentExpiresAt,
          items: orderDto(order).items,
        },
      };
    });
  }
  create(
    source: 'MOBILE' | 'CASHIER',
    actor: Principal | undefined,
    input: OrderInput,
    key: string,
  ) {
    if (input.includeCashQr && input.paymentMethod !== 'CASH') throw invalidInput();
    if (
      input.includeCheckoutToken &&
      (input.paymentMethod !== 'STRIPE' || actor || source !== 'MOBILE')
    )
      throw invalidInput();
    return this.repository.transaction(async (tx) => {
      const role = actor ? await tx.actor(actor, this.now()) : undefined;
      if (source === 'CASHIER' ? !role || !staff(role) : role && role !== 'CLIENTE')
        throw forbidden();
      if (source === 'MOBILE' && actor && input.guestName) throw invalidInput();
      const scope = `orders:create:${source}`,
        actorKey = actor ? `user:${actor.userId}` : 'guest';
      const keyHash = digest(key),
        requestHash = digest(canonical(input));
      await tx.lockIdempotency(scope, actorKey, keyHash);
      const now = this.now();
      const existing = await tx.idempotency(scope, actorKey, keyHash);
      if (existing && existing.expiresAt > now) {
        if (existing.requestHash !== requestHash)
          throw new HttpProblem(409, 'IDEMPOTENCY_CONFLICT', 'Clave usada con otra entrada');
        if (existing.status !== 'COMPLETED' || !existing.responseJson)
          throw orderConflict('Operación no completada');
        return this.creationResponse(
          tx,
          existing.responseJson,
          existing.resourceId,
          input.includeCashQr,
          input.includeCheckoutToken,
        );
      }
      if (existing) await tx.removeIdempotency(existing.id);
      if (source === 'CASHIER' && (!actor || !(await tx.activeCashSession(actor.userId))))
        throw orderConflict('Abre tu caja del turno antes de tomar órdenes');
      let customerId = source === 'MOBILE' && actor ? actor.userId : null;
      let customerNameSnapshot =
        source === 'MOBILE' && actor ? await tx.customerName(actor.userId) : null;
      if (input.customer) {
        const customer = await tx.customer(input.customer.identifier);
        if (!customer) throw notFound();
        if (customer.name !== input.customer.confirmedName)
          throw orderConflict('Debe confirmar el nombre vigente del cliente');
        customerId = customer.id;
        customerNameSnapshot = customer.name;
      }
      if (
        (customerId === null && (!input.guestName || input.guestName.trim().length === 0)) ||
        (customerId !== null && (!customerNameSnapshot || customerNameSnapshot.trim().length === 0))
      )
        throw invalidInput();
      await tx.lockCatalog();
      const priced = priceOrder(
        input,
        await tx.products([...new Set(input.items.map((item) => BigInt(item.productId)))]),
      );
      const createdAt = this.now();
      const order = await tx.create({
        source,
        paymentMethod: input.paymentMethod,
        customerId,
        customerNameSnapshot,
        createdByEmployeeId: source === 'CASHIER' && actor ? actor.userId : null,
        guestName: customerId ? null : (input.guestName ?? null),
        ...priced,
        createdAt,
        paymentExpiresAt: new Date(createdAt.getTime() + 30 * 60000),
        // Sin opt-in conservar hash no recuperable; con opt-in se reemplaza abajo atómicamente.
        cashQrTokenHash:
          input.paymentMethod === 'CASH' ? digest(randomBytes(32).toString('hex')) : null,
      });
      if (input.includeCashQr) {
        if (!this.cashQrCipher) throw unavailable();
        const token = opaque();
        await tx.saveCashQr(
          order.id,
          digest(token),
          this.cashQrCipher.seal(token, order.id),
          this.cashQrCipher.version,
        );
      }
      if (input.includeCheckoutToken) {
        if (!this.checkoutCipher) throw unavailable();
        const token = opaque();
        await tx.saveCheckoutSecret(
          order.id,
          digest(token),
          this.checkoutCipher.seal(token, order.id),
          this.checkoutCipher.version,
        );
      }
      const response = jsonValue({ data: orderDto(order) }) as Prisma.InputJsonObject;
      const record = await tx.saveIdempotency({
        scope,
        actorKey,
        keyHash,
        requestHash,
        status: 'COMPLETED',
        resourceType: 'order',
        resourceId: order.id,
        responseJson: response,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + 48 * 3600000),
      });
      // Responder la misma representación JSONB que recibirán todos los reintentos.
      return this.creationResponse(
        tx,
        record.responseJson,
        order.id,
        input.includeCashQr,
        input.includeCheckoutToken,
      );
    });
  }
  get(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      const order = await tx.get(id);
      if (
        !order ||
        (role === 'CLIENTE' && order.customerId !== actor.userId) ||
        (role === 'PREPARACION' && order.status !== 'EN_PREPARACION')
      )
        throw notFound();
      return { data: orderDto(order) };
    });
  }
  adminList(actor: Principal, input: AdminOrdersQuery) {
    const { limit, cursor, ...filters } = input;
    const scope = JSON.stringify([
      filters.from,
      filters.to,
      filters.status ?? null,
      filters.source ?? null,
      filters.method ?? null,
    ]);
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (role !== 'ADMINISTRADOR') throw forbidden();
      return paginate(
        await tx.adminList(filters, limit, decodeCursor(cursor, 'admin-orders', scope)),
        limit,
        'admin-orders',
        scope,
      );
    });
  }
  kitchenHistory(actor: Principal, input: { limit: number; cursor?: string }) {
    const after = decodeCursor(input.cursor, 'kitchen-history', 'LISTO:2h');
    return this.repository.transaction(async (tx) => {
      const now = this.now();
      const role = await tx.actor(actor, now);
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      return paginate(
        await tx.kitchenHistory(input.limit, now, after),
        input.limit,
        'kitchen-history',
        'LISTO:2h',
      );
    });
  }
  preparationAreas(actor: Principal) {
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      return { data: await tx.preparationAreas() };
    });
  }
  preparationParts(actor: Principal, input: PreparationPartsQuery) {
    const filters = JSON.stringify({ areaId: input.areaId.toString() });
    const after = decodeCursor(input.cursor, 'preparation-parts', filters);
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      return paginate(
        await tx.preparationParts(input.areaId, input.limit, after),
        input.limit,
        'preparation-parts',
        filters,
      );
    });
  }
  readyPreparationPart(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      const found = await tx.preparationPart(id);
      if (!found) throw notFound();
      await tx.lockOrder(found.orderId);
      await tx.lockPreparationPart(id);
      const part = await tx.preparationPart(id);
      if (!part) throw notFound();
      const order = await tx.get(part.orderId);
      if (!order) throw notFound();
      if (part.status === 'READY') {
        return {
          data: {
            part: {
              id: part.id.toString(),
              status: 'READY',
              readyAt: part.readyAt!.toISOString(),
            },
            order: {
              id: order.id.toString(),
              folio: order.folio,
              status: order.status,
              readyAt: order.readyAt?.toISOString() ?? null,
            },
          },
        };
      }
      if (order.status !== 'EN_PREPARACION' || !order.paidAt)
        throw orderConflict('La orden ya no está en preparación');
      const now = this.now();
      const closed = await tx.readyPreparationPart(id, actor.userId, now);
      await tx.audit(actor.userId, 'PREPARATION_PART_READY', part.orderId, now);
      if ((await tx.pendingPreparationParts(part.orderId)) === 0) {
        const ready = await tx.ready(part.orderId, actor.userId, now);
        await tx.audit(actor.userId, 'ORDER_READY', part.orderId, now);
        return {
          data: {
            part: {
              id: closed.id.toString(),
              status: 'READY',
              readyAt: closed.readyAt!.toISOString(),
            },
            order: {
              id: ready.id.toString(),
              folio: ready.folio,
              status: ready.status,
              readyAt: ready.readyAt?.toISOString() ?? null,
            },
          },
        };
      }
      return {
        data: {
          part: {
            id: closed.id.toString(),
            status: 'READY',
            readyAt: closed.readyAt!.toISOString(),
          },
          order: {
            id: order.id.toString(),
            folio: order.folio,
            status: order.status,
            readyAt: null,
          },
        },
      };
    });
  }
  preparation(actor: Principal, input: { limit: number; cursor?: string }) {
    const after = decodeCursor(input.cursor, 'preparation-orders', 'EN_PREPARACION');
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      return paginate(
        await tx.preparation(input.limit, after),
        input.limit,
        'preparation-orders',
        'EN_PREPARACION',
      );
    });
  }
  searchCustomer(actor: Principal, identifier: string) {
    return this.repository.transaction(async (tx) => {
      if (!staff(await tx.actor(actor, this.now()))) throw forbidden();
      const customer = await tx.customer(identifier);
      if (!customer) throw notFound();
      return { data: customer };
    });
  }
  listCustomers(actor: Principal, query?: string) {
    return this.repository.transaction(async (tx) => {
      if (!staff(await tx.actor(actor, this.now()))) throw forbidden();
      return { data: await tx.customerList(query) };
    });
  }
  associate(actor: Principal, id: bigint, input: CustomerSelection) {
    return this.repository.transaction(async (tx) => {
      if (!staff(await tx.actor(actor, this.now()))) throw forbidden();
      // Cliente antes de orden: mismo orden de locks que creación y futuras asociaciones.
      const customer = await tx.customer(input.identifier);
      if (!customer) throw notFound();
      if (customer.name !== input.confirmedName)
        throw orderConflict('Debe confirmar el nombre vigente del cliente');
      await tx.lockOrder(id);
      const order = await tx.get(id);
      if (!order) throw notFound();
      if (order.status !== 'PENDIENTE_PAGO' || order.paidAt || order.paymentExpiresAt <= this.now())
        throw orderConflict('La asociación solo se cambia antes del pago y vencimiento');
      const updated = await tx.associate(id, customer.id, customer.name);
      await tx.audit(actor.userId, 'ORDER_CUSTOMER_ASSOCIATED', id, this.now());
      return { data: orderDto(updated) };
    });
  }
  ready(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      const role = await tx.actor(actor, this.now());
      if (!staff(role) && role !== 'PREPARACION') throw forbidden();
      await tx.lockOrder(id);
      const order = await tx.get(id);
      if (!order) throw notFound();
      if (order.status !== 'EN_PREPARACION' || !order.paidAt)
        throw orderConflict('Solo órdenes pagadas EN_PREPARACION pueden pasar a LISTO');
      if (
        order.paymentMethod === 'CASH' &&
        !(await tx.hasSuccessfulCashPayment(id, order.totalCents))
      )
        throw orderConflict('Falta pago CASH exitoso y venta coherente');
      if (
        order.paymentMethod === 'STRIPE' &&
        !(await tx.hasSuccessfulStripePayment(id, order.totalCents))
      )
        throw orderConflict('Falta pago STRIPE exitoso y venta coherente');
      const now = this.now(),
        updated = await tx.ready(id, actor.userId, now);
      await tx.audit(actor.userId, 'ORDER_READY', id, now);
      return { data: orderDto(updated) };
    });
  }
}
