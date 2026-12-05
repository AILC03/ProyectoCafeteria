import { ApiError, apiFetch } from '../../../../shared/api/client';
import { parseTicket, UnverifiableCashPaymentResponseError, type Ticket } from '../../payment/paymentApi';
import { MAX_PERIOD_MS, type PeriodRange } from '../dashboard/periods';

const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const ID_PATTERN = /^[1-9][0-9]{0,18}$/;
const CENTS_PATTERN = /^(0|[1-9][0-9]{0,18})$/;

export type AdminOrderStatus = 'PENDIENTE_PAGO' | 'EN_PREPARACION' | 'LISTO' | 'EXPIRADA';
export type AdminOrderSource = 'MOBILE' | 'CASHIER';
export type AdminOrderMethod = 'CASH' | 'STRIPE';
export type AdminOrderFilter = {
  status?: AdminOrderStatus;
  source?: AdminOrderSource;
  method?: AdminOrderMethod;
};

export type AdminOrder = {
  id: string;
  folio: string;
  source: AdminOrderSource;
  status: AdminOrderStatus;
  paymentMethod: AdminOrderMethod;
  totalCents: string;
  customerId: string | null;
  customerName: string | null;
  guestName: string | null;
  paymentExpiresAt: string;
  paidAt: string | null;
  readyAt: string | null;
  createdAt: string;
};

export type AdminOrderItemOption = {
  optionValueId: string;
  groupName: string;
  optionName: string;
  surchargeCents: string;
};

export type AdminOrderItem = {
  id: string;
  productId: string;
  productName: string;
  basePriceCents: string;
  unitPriceCents: string;
  quantity: number;
  lineTotalCents: string;
  options: AdminOrderItemOption[];
};

export type AdminOrderDetail = AdminOrder & {
  readyByEmployeeId: string | null;
  items: AdminOrderItem[];
};

export type AdminOrdersPage = {
  items: AdminOrder[];
  nextCursor: string | null;
  limit: number;
};

export class UnverifiableAdminOrdersError extends Error {
  constructor() {
    super('La respuesta del listado de órdenes no se puede verificar');
    this.name = 'UnverifiableAdminOrdersError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}

function isUtc(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    UTC_INSTANT.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isNullableUtc(value: unknown): value is string | null {
  return value === null || isUtc(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

function isNullableId(value: unknown): value is string | null {
  return value === null || isId(value);
}

function isCents(value: unknown): value is string {
  return typeof value === 'string' && CENTS_PATTERN.test(value);
}

function isStatus(value: unknown): value is AdminOrderStatus {
  return (
    value === 'PENDIENTE_PAGO' ||
    value === 'EN_PREPARACION' ||
    value === 'LISTO' ||
    value === 'EXPIRADA'
  );
}

function isSource(value: unknown): value is AdminOrderSource {
  return value === 'MOBILE' || value === 'CASHIER';
}

function isMethod(value: unknown): value is AdminOrderMethod {
  return value === 'CASH' || value === 'STRIPE';
}

function parseOrder(value: unknown): AdminOrder {
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'id',
      'folio',
      'source',
      'status',
      'paymentMethod',
      'totalCents',
      'customerId',
      'customerName',
      'guestName',
      'paymentExpiresAt',
      'paidAt',
      'readyAt',
      'createdAt',
    ]) ||
    !isId(value.id) ||
    typeof value.folio !== 'string' ||
    !/^A[0-9]{6,}$/.test(value.folio) ||
    !isSource(value.source) ||
    !isStatus(value.status) ||
    !isMethod(value.paymentMethod) ||
    !isCents(value.totalCents) ||
    !isNullableId(value.customerId) ||
    !(value.customerName === null || (typeof value.customerName === 'string' && value.customerName.length > 0 && value.customerName.length <= 120)) ||
    !(value.guestName === null || (typeof value.guestName === 'string' && value.guestName.length > 0 && value.guestName.length <= 120)) ||
    !isUtc(value.paymentExpiresAt) ||
    !isNullableUtc(value.paidAt) ||
    !isNullableUtc(value.readyAt) ||
    !isUtc(value.createdAt) ||
    (value.status === 'PENDIENTE_PAGO' && value.paidAt !== null) ||
    (value.status === 'EN_PREPARACION' && value.paidAt === null) ||
    (value.status === 'LISTO' && value.readyAt === null)
  ) {
    throw new UnverifiableAdminOrdersError();
  }
  return value as AdminOrder;
}

function parsePage(value: unknown, limit: number): AdminOrdersPage {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['data', 'page']) ||
    !Array.isArray(value.data) ||
    !isRecord(value.page) ||
    !exactKeys(value.page, ['limit', 'nextCursor']) ||
    value.page.limit !== limit ||
    !(value.page.nextCursor === null || typeof value.page.nextCursor === 'string')
  ) {
    throw new UnverifiableAdminOrdersError();
  }
  return {
    items: value.data.map(parseOrder),
    nextCursor: value.page.nextCursor as string | null,
    limit,
  };
}

export async function getAdminOrders(
  period: PeriodRange,
  filters: AdminOrderFilter,
  cursor: string | undefined,
  limit: number,
  signal?: AbortSignal,
): Promise<AdminOrdersPage> {
  const start = Date.parse(period.from);
  const end = Date.parse(period.to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || end - start > MAX_PERIOD_MS) {
    throw new TypeError('El rango de fechas no es válido.');
  }
  const query = new URLSearchParams({ from: period.from, to: period.to, limit: String(limit) });
  if (filters.status !== undefined) query.set('status', filters.status);
  if (filters.source !== undefined) query.set('source', filters.source);
  if (filters.method !== undefined) query.set('method', filters.method);
  if (cursor !== undefined) query.set('cursor', cursor);
  const response = await apiFetch<unknown>(`/admin/orders?${query.toString()}`, { signal });
  return parsePage(response, limit);
}

function parseOption(value: unknown): AdminOrderItemOption {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['optionValueId', 'groupName', 'optionName', 'surchargeCents']) ||
    !isId(value.optionValueId) ||
    typeof value.groupName !== 'string' ||
    typeof value.optionName !== 'string' ||
    !isCents(value.surchargeCents)
  ) {
    throw new UnverifiableAdminOrdersError();
  }
  return value as AdminOrderItemOption;
}

function parseItem(value: unknown): AdminOrderItem {
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'id',
      'productId',
      'productName',
      'basePriceCents',
      'unitPriceCents',
      'quantity',
      'lineTotalCents',
      'options',
    ]) ||
    !isId(value.id) ||
    !isId(value.productId) ||
    typeof value.productName !== 'string' ||
    !isCents(value.basePriceCents) ||
    !isCents(value.unitPriceCents) ||
    !Number.isInteger(value.quantity) ||
    (value.quantity as number) < 1 ||
    (value.quantity as number) > 99 ||
    !isCents(value.lineTotalCents) ||
    !Array.isArray(value.options)
  ) {
    throw new UnverifiableAdminOrdersError();
  }
  return {
    id: value.id as string,
    productId: value.productId as string,
    productName: value.productName as string,
    basePriceCents: value.basePriceCents as string,
    unitPriceCents: value.unitPriceCents as string,
    quantity: value.quantity as number,
    lineTotalCents: value.lineTotalCents as string,
    options: value.options.map(parseOption),
  };
}

export async function getAdminOrderTicket(
  orderId: string,
  signal?: AbortSignal,
): Promise<Ticket> {
  if (!isId(orderId)) throw new TypeError('El identificador de la orden no es válido.');
  const response = await apiFetch<{ data?: unknown }>(`/admin/orders/${orderId}/ticket`, { signal });
  try {
    return parseTicket(response.data);
  } catch (error) {
    if (error instanceof UnverifiableCashPaymentResponseError)
      throw new UnverifiableAdminOrdersError();
    throw error;
  }
}

export async function getAdminOrderDetail(
  id: string,
  signal?: AbortSignal,
): Promise<AdminOrderDetail> {
  if (!isId(id)) throw new TypeError('El identificador de la orden no es válido.');
  const response = await apiFetch<{ data?: unknown }>(`/orders/${id}`, { signal });
  const value = response.data;
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'id',
      'folio',
      'source',
      'status',
      'paymentMethod',
      'totalCents',
      'customerId',
      'customerName',
      'guestName',
      'paymentExpiresAt',
      'paidAt',
      'readyAt',
      'readyByEmployeeId',
      'createdAt',
      'items',
    ]) ||
    !isId(value.id) ||
    typeof value.folio !== 'string' ||
    !isSource(value.source) ||
    !isStatus(value.status) ||
    !isMethod(value.paymentMethod) ||
    !isCents(value.totalCents) ||
    !isNullableId(value.customerId) ||
    !(value.customerName === null || (typeof value.customerName === 'string' && value.customerName.length > 0 && value.customerName.length <= 120)) ||
    !(value.guestName === null || (typeof value.guestName === 'string' && value.guestName.length > 0)) ||
    !isUtc(value.paymentExpiresAt) ||
    !isNullableUtc(value.paidAt) ||
    !isNullableUtc(value.readyAt) ||
    !isNullableId(value.readyByEmployeeId) ||
    !isUtc(value.createdAt) ||
    !Array.isArray(value.items)
  ) {
    throw new UnverifiableAdminOrdersError();
  }
  return {
    id: value.id as string,
    folio: value.folio as string,
    source: value.source as AdminOrderSource,
    status: value.status as AdminOrderStatus,
    paymentMethod: value.paymentMethod as AdminOrderMethod,
    totalCents: value.totalCents as string,
    customerId: value.customerId as string | null,
    customerName: value.customerName as string | null,
    guestName: value.guestName as string | null,
    paymentExpiresAt: value.paymentExpiresAt as string,
    paidAt: value.paidAt as string | null,
    readyAt: value.readyAt as string | null,
    readyByEmployeeId: value.readyByEmployeeId as string | null,
    createdAt: value.createdAt as string,
    items: value.items.map(parseItem),
  };
}

export function formatAdminOrdersError(error: unknown): string {
  if (error instanceof UnverifiableAdminOrdersError) {
    return 'La respuesta de las órdenes no se puede verificar. No se muestran datos parciales.';
  }
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tienes permiso para consultar las órdenes.';
    if (error.status === 401) return 'Tu sesión venció. Vuelve a iniciar sesión.';
    if (error.status === 429) return 'Demasiadas consultas. Espera un momento y reintenta.';
    return error.message;
  }
  if (error instanceof TypeError) return error.message;
  return 'No fue posible consultar las órdenes.';
}
