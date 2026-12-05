import { z } from 'zod';
import { idSchema, pageQuerySchema } from '../../shared/http/pagination.js';
import { normalizeMxPhone } from '../../shared/http/customer-input.js';

export const emptyInput = z.object({}).strict();
export const operationKey = z
  .string()
  .uuid()
  .regex(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i)
  .transform((key) => key.toLowerCase());
export const customerIdentifier = z
  .string()
  .trim()
  .max(32)
  .transform((value) => {
    return normalizeMxPhone(value.toUpperCase());
  })
  .pipe(z.string().regex(/^(C\d{1,19}|\+52\d{10})$/));
export const customerSearch = z.object({ identifier: customerIdentifier }).strict();
export const customerList = z.object({ query: z.string().trim().max(120).optional() }).strict();
export const customerSelection = customerSearch.extend({
  confirmedName: z.string().trim().min(1).max(120),
});
export const orderLine = z
  .object({
    productId: idSchema,
    quantity: z.number().int().min(1).max(99),
    optionValueIds: z
      .array(idSchema)
      .max(5000)
      .default([])
      .refine((values) => new Set(values).size === values.length),
  })
  .strict();
export const mobileOrder = z
  .object({
    paymentMethod: z.enum(['CASH', 'STRIPE']),
    includeCashQr: z.boolean().optional(),
    includeCheckoutToken: z.boolean().optional(),
    guestName: z.string().trim().min(1).max(120).optional(),
    items: z.array(orderLine).min(1).max(50),
  })
  .strict()
  .refine((body) => !body.includeCashQr || body.paymentMethod === 'CASH')
  .refine((body) => !body.includeCheckoutToken || body.paymentMethod === 'STRIPE');
export const cashierOrder = mobileOrder
  .safeExtend({
    paymentMethod: z.literal('CASH'),
    customer: customerSelection.optional(),
  })
  .superRefine((body, context) => {
    const hasCustomer = body.customer !== undefined;
    const hasGuest = body.guestName !== undefined;
    if (hasCustomer === hasGuest)
      context.addIssue({
        code: 'custom',
        message: 'La orden requiere un cliente registrado o un nombre de invitado',
        path: hasCustomer ? ['guestName'] : ['customer'],
      });
  });
export type OrderInput = z.infer<typeof mobileOrder> & {
  customer?: z.infer<typeof customerSelection>;
};
export type CustomerSelection = z.infer<typeof customerSelection>;
export const cashQrScan = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();

/** Rango máximo del historial administrativo de órdenes: un año. */
export const ADMIN_ORDERS_MAX_RANGE_MS = 366 * 24 * 60 * 60 * 1000;
const ADMIN_ORDER_UTC_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?Z$/;
const adminOrderInstant = z.string().datetime().regex(ADMIN_ORDER_UTC_INSTANT);
/** Convierte el instante UTC a microsegundos sin truncar como `Date`. */
export function adminOrderInstantMicros(value: string): bigint | null {
  const match = ADMIN_ORDER_UTC_INSTANT.exec(value);
  if (!match) return null;
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setUTCHours(Number(match[4]), Number(match[5]), Number(match[6]), 0);
  const fraction = BigInt((match[7] ?? '').padEnd(6, '0'));
  return BigInt(date.getTime()) * 1000n + fraction;
}
/**
 * Entrada E3-01: rango obligatorio por `createdAt` UTC `[from,to)`, filtros
 * cerrados y paginación por cursor. Rechaza campos extra, arrays y repetidos.
 */
export const adminOrdersQuery = pageQuerySchema
  .extend({
    from: adminOrderInstant,
    to: adminOrderInstant,
    status: z.enum(['PENDIENTE_PAGO', 'EN_PREPARACION', 'LISTO', 'EXPIRADA']).optional(),
    source: z.enum(['MOBILE', 'CASHIER']).optional(),
    method: z.enum(['CASH', 'STRIPE']).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const from = adminOrderInstantMicros(value.from),
      to = adminOrderInstantMicros(value.to);
    if (from === null || to === null) return;
    if (!(from < to)) {
      context.addIssue({
        code: 'custom',
        message: 'El rango debe ser positivo y exclusivo al final',
        path: ['to'],
      });
    } else if (to - from > BigInt(ADMIN_ORDERS_MAX_RANGE_MS) * 1000n) {
      context.addIssue({
        code: 'custom',
        message: 'El rango supera el límite de un año',
        path: ['to'],
      });
    }
  });
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuery>;
export type AdminOrdersFilters = Omit<AdminOrdersQuery, 'limit' | 'cursor'>;
