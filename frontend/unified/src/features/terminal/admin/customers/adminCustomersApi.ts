import { ApiError, apiFetch } from '../../../../shared/api/client';

const ID_PATTERN = /^[1-9][0-9]{0,18}$/;
const CUSTOMER_NUMBER_PATTERN = /^C[0-9]{1,19}$/;
const PHONE_PATTERN = /^\+52[0-9]{10}$/;
const SALE_NUMBER_PATTERN = /^V[0-9]{6,}$/;
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

export type AdminCustomerSearch = {
  id: string;
  name: string;
  customerNumber: string;
};

export type AdminCustomerRecentSale = {
  id: string;
  saleNumber: string;
  soldAt: string;
};

export type AdminCustomerDetail = AdminCustomerSearch & {
  phone: string;
  recentSale: AdminCustomerRecentSale | null;
};

export class UnverifiableAdminCustomerError extends Error {
  constructor() {
    super('La respuesta de clientes no se puede verificar');
    this.name = 'UnverifiableAdminCustomerError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}

function parseSearch(value: unknown): AdminCustomerSearch {
  if (!isRecord(value) || !('id' in value) || !('name' in value) || !('customerNumber' in value)) {
    throw new UnverifiableAdminCustomerError();
  }
  const allowed = ['id', 'name', 'customerNumber', 'phone'];
  if (
    !Object.keys(value).every((key) => allowed.includes(key)) ||
    typeof value.id !== 'string' ||
    !ID_PATTERN.test(value.id) ||
    typeof value.name !== 'string' ||
    value.name.length === 0 ||
    typeof value.customerNumber !== 'string' ||
    !CUSTOMER_NUMBER_PATTERN.test(value.customerNumber) ||
    ('phone' in value && (typeof value.phone !== 'string' || !PHONE_PATTERN.test(value.phone)))
  ) {
    throw new UnverifiableAdminCustomerError();
  }
  return {
    id: value.id,
    name: value.name,
    customerNumber: value.customerNumber,
  };
}

function parseDetail(value: unknown): AdminCustomerDetail {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['id', 'name', 'customerNumber', 'phone', 'recentSale']) ||
    typeof value.id !== 'string' ||
    !ID_PATTERN.test(value.id) ||
    typeof value.name !== 'string' ||
    value.name.length === 0 ||
    typeof value.customerNumber !== 'string' ||
    !CUSTOMER_NUMBER_PATTERN.test(value.customerNumber) ||
    typeof value.phone !== 'string' ||
    !PHONE_PATTERN.test(value.phone)
  ) {
    throw new UnverifiableAdminCustomerError();
  }
  if (value.recentSale !== null) {
    if (
      !isRecord(value.recentSale) ||
      !exactKeys(value.recentSale, ['id', 'saleNumber', 'soldAt']) ||
      typeof value.recentSale.id !== 'string' ||
      !ID_PATTERN.test(value.recentSale.id) ||
      typeof value.recentSale.saleNumber !== 'string' ||
      !SALE_NUMBER_PATTERN.test(value.recentSale.saleNumber) ||
      typeof value.recentSale.soldAt !== 'string' ||
      !UTC_INSTANT.test(value.recentSale.soldAt) ||
      !Number.isFinite(Date.parse(value.recentSale.soldAt))
    ) {
      throw new UnverifiableAdminCustomerError();
    }
  }
  return value as AdminCustomerDetail;
}

export async function searchAdminCustomer(
  identifier: string,
  signal?: AbortSignal,
): Promise<AdminCustomerSearch> {
  const trimmed = identifier.trim();
  if (trimmed.length === 0 || trimmed.length > 32) throw new TypeError('Identificador inválido.');
  const normalized = /^C/i.test(trimmed)
    ? trimmed.toUpperCase()
    : normalizePhone(trimmed);
  const response = await apiFetch<{ data?: unknown }>('/cashier/customers/search', {
    method: 'POST',
    body: { identifier: normalized },
    signal,
  });
  return parseSearch(response.data);
}

export async function getAdminCustomer(
  id: string,
  signal?: AbortSignal,
): Promise<AdminCustomerDetail> {
  if (!ID_PATTERN.test(id)) throw new TypeError('Identificador inválido.');
  const response = await apiFetch<{ data?: unknown }>(`/admin/customers/${id}`, { signal });
  return parseDetail(response.data);
}

function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (/^[0-9]{10}$/.test(digits)) return `+52${digits}`;
  if (/^52[0-9]{10}$/.test(digits)) return `+${digits}`;
  throw new TypeError('El teléfono debe tener 10 dígitos o incluir +52.');
}

export async function correctAdminCustomer(
  id: string,
  input: { name?: string; phone?: string; reason: string },
): Promise<{ id: string; name: string; customerNumber: string; phone: string }> {
  if (!ID_PATTERN.test(id)) throw new TypeError('Identificador inválido.');
  const name = input.name?.trim();
  const phone = input.phone?.trim() ? normalizePhone(input.phone) : undefined;
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 500) throw new TypeError('Indica un motivo válido.');
  if (!name && !phone) throw new TypeError('Indica al menos un nombre o teléfono.');
  if (name !== undefined && (name.length < 1 || name.length > 120))
    throw new TypeError('El nombre debe tener entre 1 y 120 caracteres.');
  if (phone !== undefined && !PHONE_PATTERN.test(phone))
    throw new TypeError('El teléfono debe incluir +52 y 10 dígitos.');
  const response = await apiFetch<{ data?: unknown }>(`/admin/customers/${id}`, {
    method: 'PATCH',
    body: { ...(name ? { name } : {}), ...(phone ? { phone } : {}), reason },
  });
  const value = response.data;
  if (
    !isRecord(value) ||
    !exactKeys(value, ['id', 'customerNumber', 'name', 'phone']) ||
    typeof value.id !== 'string' ||
    !ID_PATTERN.test(value.id) ||
    typeof value.customerNumber !== 'string' ||
    !CUSTOMER_NUMBER_PATTERN.test(value.customerNumber) ||
    typeof value.name !== 'string' ||
    typeof value.phone !== 'string' ||
    !PHONE_PATTERN.test(value.phone)
  ) {
    throw new UnverifiableAdminCustomerError();
  }
  return value as { id: string; name: string; customerNumber: string; phone: string };
}

export async function resetAdminCustomerPin(
  id: string,
  input: {
    temporaryPin: string;
    reason: string;
    verificationSummary: string;
    recentSaleId: string;
  },
): Promise<void> {
  if (!ID_PATTERN.test(id)) throw new TypeError('Identificador inválido.');
  if (!/^[0-9]{4}$/.test(input.temporaryPin))
    throw new TypeError('El NIP temporal debe tener exactamente cuatro dígitos.');
  if (input.reason.trim().length === 0 || input.reason.trim().length > 500)
    throw new TypeError('Indica un motivo válido.');
  if (input.verificationSummary.trim().length === 0 || input.verificationSummary.trim().length > 500)
    throw new TypeError('Describe la verificación presencial.');
  if (!ID_PATTERN.test(input.recentSaleId))
    throw new TypeError('La venta reciente no es verificable.');
  await apiFetch(`/admin/customers/${id}/pin-reset`, {
    method: 'POST',
    body: {
      temporaryPin: input.temporaryPin,
      reason: input.reason.trim(),
      verificationSummary: input.verificationSummary.trim(),
      recentSaleId: input.recentSaleId,
    },
  });
}

export function formatAdminCustomerError(error: unknown): string {
  if (error instanceof UnverifiableAdminCustomerError)
    return 'La respuesta del cliente no se puede verificar. No se muestran datos parciales.';
  if (error instanceof ApiError) {
    if (error.status === 404) return 'No existe un cliente activo con esos datos.';
    if (error.status === 409) return 'El teléfono ya está registrado en otra cuenta.';
    if (error.status === 403) return 'No tienes permiso para administrar clientes.';
    if (error.status === 401) return 'Tu sesión venció. Vuelve a iniciar sesión.';
    if (error.status === 429) return 'Demasiadas solicitudes. Espera un momento y reintenta.';
    return error.message;
  }
  if (error instanceof TypeError) return error.message;
  return 'No fue posible completar la operación de cliente.';
}
