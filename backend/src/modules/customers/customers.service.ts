import { createHash } from 'node:crypto';
import { decodeCursor, paginate } from '../../shared/http/pagination.js';
import { unavailable, notFound } from '../../shared/http/problem.js';
import { digest, forbidden, opaque } from '../auth/auth.tokens.js';
import type { Principal } from '../auth/auth.types.js';
import { orderConflict } from '../orders/orders.pricing.js';
import type { TicketCipher } from '../tickets/tickets.cipher.js';
import type { CustomersRepository } from './customers.repository.js';
import { repeatSelection } from './customers.repeat.js';

const hash = (input: string) => createHash('sha256').update(input).digest('hex');

export class CustomersService {
  constructor(
    readonly repository: CustomersRepository,
    readonly now: () => Date = () => new Date(),
    readonly cashQrCipher?: TicketCipher,
  ) {}
  profile(actor: Principal) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      const profile = await tx.profile(actor.userId);
      if (!profile?.customerNumber || !profile.phone) throw unavailable();
      return { data: profile };
    });
  }
  history(actor: Principal, input: { limit: number; cursor?: string }) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      const filters = digest(`customer-history:${actor.userId}`);
      const after = decodeCursor(input.cursor, 'customer-orders', filters);
      return paginate(
        await tx.history(actor.userId, input.limit, after),
        input.limit,
        'customer-orders',
        filters,
      );
    });
  }
  favorites(actor: Principal, input: { limit: number; cursor?: string }) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      const filters = digest(`customer-favorites:${actor.userId}`);
      const after = decodeCursor(input.cursor, 'customer-favorites', filters);
      return paginate(
        await tx.favorites(actor.userId, input.limit, after),
        input.limit,
        'customer-favorites',
        filters,
      );
    });
  }
  addFavorite(actor: Principal, productId: bigint) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      await tx.orders.lockCatalog();
      if (!(await tx.visibleProduct(productId))) throw notFound();
      await tx.addFavorite(actor.userId, productId, this.now());
    });
  }
  removeFavorite(actor: Principal, productId: bigint) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      await tx.removeFavorite(actor.userId, productId);
    });
  }
  repeatPreview(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      // Catálogo antes de orden existente, conforme al protocolo de integridad.
      await tx.orders.lockCatalog();
      await tx.orders.lockOrder(id);
      const order = await tx.orders.get(id);
      if (!order || order.customerId !== actor.userId) throw notFound();
      const source = {
        id: order.id,
        items: order.order_item_orderId.map((item) => ({
          productId: item.productId,
          productName: item.productNameSnapshot,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          options: item.order_item_option_orderItemId.map((option) => ({
            optionValueId: option.optionValueId,
            optionName: option.optionNameSnapshot,
          })),
        })),
      };
      return {
        data: repeatSelection(
          source,
          await tx.orders.products([...new Set(source.items.map((item) => item.productId))]),
        ),
      };
    });
  }
  cashQr(actor: Principal, id: bigint) {
    return this.repository.transaction(async (tx) => {
      if ((await tx.orders.actor(actor, this.now())) !== 'CLIENTE') throw forbidden();
      await tx.orders.lockOrder(id);
      const order = await tx.orders.get(id);
      if (!order || order.customerId !== actor.userId) throw notFound();
      if (
        order.paymentMethod !== 'CASH' ||
        order.status !== 'PENDIENTE_PAGO' ||
        order.paidAt ||
        order.paymentExpiresAt <= this.now()
      )
        throw orderConflict('Orden no cobrable en efectivo');
      let secret = await tx.orders.cashQr(id);
      if (!secret?.cashQrEncryptedPayload) {
        if (!this.cashQrCipher) throw unavailable();
        const token = opaque();
        await tx.orders.saveCashQr(
          id,
          hash(token),
          this.cashQrCipher.seal(token, id),
          this.cashQrCipher.version,
        );
        await tx.orders.audit(actor.userId, 'ORDER_CASH_QR_ISSUED', id, this.now());
        secret = await tx.orders.cashQr(id);
      }
      if (!secret?.cashQrEncryptedPayload || !secret.cashQrKeyVersion || !this.cashQrCipher)
        throw unavailable();
      const token = this.cashQrCipher.open(
        secret.cashQrEncryptedPayload,
        id,
        secret.cashQrKeyVersion,
      );
      if (hash(token) !== secret.cashQrTokenHash) throw unavailable();
      return {
        data: {
          purpose: 'CASH_PAYMENT',
          token,
          qrPayload: `cafeteria:cash:${token}`,
          expiresAt: secret.paymentExpiresAt,
        },
      };
    });
  }
}
