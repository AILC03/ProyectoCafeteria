import { ApiError, apiFetch } from '../../../shared/api/client';

const ID = /^[1-9][0-9]{0,18}$/;
const CENTS = /^(0|[1-9][0-9]{0,6})$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const ADMIN_ROOT_KEYS = new Set(['data']);
const ADMIN_PRODUCT_KEYS = new Set([
  'id', 'categoryId', 'name', 'description', 'basePriceCents', 'imageUrl',
  'imagePublicId', 'imageVersion', 'isAvailable', 'deletedAt', 'createdAt', 'updatedAt',
]);

export type AvailabilityProduct = {
  id: string;
  name: string;
  basePriceCents: string;
  isAvailable: boolean;
};

export type AvailabilityCategory = {
  id: string;
  name: string;
  isActive: boolean;
  products: AvailabilityProduct[];
};

export type AvailabilityOptionValue = {
  id: string;
  name: string;
  isAvailable: boolean;
};

export type AvailabilityOptionGroup = {
  id: string;
  name: string;
  values: AvailabilityOptionValue[];
};

export type AvailabilityCatalog = {
  categories: AvailabilityCategory[];
  optionGroups: AvailabilityOptionGroup[];
};

export type AvailabilitySection = 'products' | 'optionValues' | 'categories';

/** A successful response that cannot be matched to the contract is never applied locally. */
export class UnverifiableAvailabilityResponseError extends Error {
  constructor() {
    super('La respuesta de disponibilidad no se puede verificar');
    this.name = 'UnverifiableAvailabilityResponseError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: ReadonlySet<string>): boolean {
  return Object.keys(value).every((key) => keys.has(key));
}

function name(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= max;
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

function dateTime(value: unknown): value is string {
  return typeof value === 'string' && DATE_TIME.test(value) && Number.isFinite(Date.parse(value));
}

function parseAvailabilityProduct(value: unknown): AvailabilityProduct {
  if (!isRecord(value)
    || !hasOnlyKeys(value, new Set(['id', 'name', 'basePriceCents', 'isAvailable']))
    || !identifier(value.id)
    || !name(value.name, 160)
    || typeof value.basePriceCents !== 'string' || !CENTS.test(value.basePriceCents)
    || typeof value.isAvailable !== 'boolean') {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    id: value.id,
    name: value.name,
    basePriceCents: value.basePriceCents,
    isAvailable: value.isAvailable,
  };
}

function parseAvailabilityCategory(value: unknown): AvailabilityCategory {
  if (!isRecord(value)
    || !hasOnlyKeys(value, new Set(['id', 'name', 'isActive', 'products']))
    || !identifier(value.id)
    || !name(value.name, 120)
    || typeof value.isActive !== 'boolean'
    || !Array.isArray(value.products)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    id: value.id,
    name: value.name,
    isActive: value.isActive,
    products: value.products.map(parseAvailabilityProduct),
  };
}

function parseAvailabilityValue(value: unknown): AvailabilityOptionValue {
  if (!isRecord(value)
    || !hasOnlyKeys(value, new Set(['id', 'name', 'isAvailable']))
    || !identifier(value.id)
    || !name(value.name, 120)
    || typeof value.isAvailable !== 'boolean') {
    throw new UnverifiableAvailabilityResponseError();
  }
  return { id: value.id, name: value.name, isAvailable: value.isAvailable };
}

function parseAvailabilityGroup(value: unknown): AvailabilityOptionGroup {
  if (!isRecord(value)
    || !hasOnlyKeys(value, new Set(['id', 'name', 'values']))
    || !identifier(value.id)
    || !name(value.name, 120)
    || !Array.isArray(value.values)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    id: value.id,
    name: value.name,
    values: value.values.map(parseAvailabilityValue),
  };
}

function parseAvailabilityCatalog(value: unknown): AvailabilityCatalog {
  if (!isRecord(value)
    || !hasOnlyKeys(value, ADMIN_ROOT_KEYS)
    || !isRecord(value.data)
    || !hasOnlyKeys(value.data, new Set(['categories', 'optionGroups']))
    || !Array.isArray(value.data.categories)
    || !Array.isArray(value.data.optionGroups)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    categories: value.data.categories.map(parseAvailabilityCategory),
    optionGroups: value.data.optionGroups.map(parseAvailabilityGroup),
  };
}

function parseAdminProduct(value: unknown): AvailabilityProduct {
  if (!isRecord(value) || !hasOnlyKeys(value, ADMIN_PRODUCT_KEYS)
    || !identifier(value.id)
    || !identifier(value.categoryId)
    || !name(value.name, 160)
    || (value.description !== null && typeof value.description !== 'string')
    || typeof value.basePriceCents !== 'string' || !CENTS.test(value.basePriceCents)
    || (value.imageUrl !== null && typeof value.imageUrl !== 'string')
    || (value.imagePublicId !== null && (typeof value.imagePublicId !== 'string' || value.imagePublicId.length < 1 || value.imagePublicId.length > 255))
    || (value.imageVersion !== null && (typeof value.imageVersion !== 'string' || value.imageVersion.length < 1 || value.imageVersion.length > 40))
    || typeof value.isAvailable !== 'boolean'
    || (value.deletedAt !== null && !dateTime(value.deletedAt))
    || !dateTime(value.createdAt) || !dateTime(value.updatedAt)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    id: value.id,
    name: value.name,
    basePriceCents: value.basePriceCents,
    isAvailable: value.isAvailable,
  };
}

/**
 * Operational catalogue for the availability screen: enabled and disabled
 * categories, products, option groups and option values. No local cache.
 */
export async function listAvailabilityCatalog(signal?: AbortSignal): Promise<AvailabilityCatalog> {
  const response = await apiFetch<unknown>('/availability', { signal });
  return parseAvailabilityCatalog(response);
}

/** The only availability mutation allowed to CAJERO; body is exactly `{ isAvailable }`. */
export async function setProductAvailability(productId: string, isAvailable: boolean): Promise<AvailabilityProduct> {
  if (typeof productId !== 'string' || !ID.test(productId)) throw new TypeError('Producto no válido.');
  if (typeof isAvailable !== 'boolean') throw new TypeError('La disponibilidad debe ser booleana.');
  const response = await apiFetch<unknown>(`/products/${productId}/availability`, {
    method: 'PATCH',
    body: { isAvailable },
  });
  if (!isRecord(response) || !hasOnlyKeys(response, ADMIN_ROOT_KEYS)) throw new UnverifiableAvailabilityResponseError();
  const product = parseAdminProduct(response.data);
  if (product.id !== productId || product.isAvailable !== isAvailable) throw new UnverifiableAvailabilityResponseError();
  return product;
}

/** Body is exactly `{ isActive }`; disabled categories disappear from the public catalogue. */
export async function setCategoryAvailability(categoryId: string, isActive: boolean): Promise<Pick<AvailabilityCategory, 'id' | 'name' | 'isActive'>> {
  if (typeof categoryId !== 'string' || !ID.test(categoryId)) throw new TypeError('Categoría no válida.');
  if (typeof isActive !== 'boolean') throw new TypeError('La disponibilidad debe ser booleana.');
  const response = await apiFetch<unknown>(`/categories/${categoryId}/availability`, {
    method: 'PATCH',
    body: { isActive },
  });
  if (!isRecord(response) || !hasOnlyKeys(response, ADMIN_ROOT_KEYS) || !isRecord(response.data)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  const data = response.data;
  if (!hasOnlyKeys(data, new Set(['id', 'name', 'isActive']))
    || !identifier(data.id) || data.id !== categoryId
    || !name(data.name, 120)
    || typeof data.isActive !== 'boolean'
    || data.isActive !== isActive) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return { id: data.id, name: data.name, isActive: data.isActive };
}

/** Body is exactly `{ isAvailable }`; the value is global to every product that shares its group. */
export async function setOptionValueAvailability(valueId: string, isAvailable: boolean): Promise<AvailabilityOptionValue & { optionGroupId: string }> {
  if (typeof valueId !== 'string' || !ID.test(valueId)) throw new TypeError('Valor de opción no válido.');
  if (typeof isAvailable !== 'boolean') throw new TypeError('La disponibilidad debe ser booleana.');
  const response = await apiFetch<unknown>(`/option-values/${valueId}/availability`, {
    method: 'PATCH',
    body: { isAvailable },
  });
  if (!isRecord(response) || !hasOnlyKeys(response, ADMIN_ROOT_KEYS) || !isRecord(response.data)) {
    throw new UnverifiableAvailabilityResponseError();
  }
  const data = response.data;
  if (!hasOnlyKeys(data, new Set(['id', 'optionGroupId', 'name', 'isAvailable']))
    || !identifier(data.id) || data.id !== valueId
    || !identifier(data.optionGroupId)
    || !name(data.name, 120)
    || typeof data.isAvailable !== 'boolean'
    || data.isAvailable !== isAvailable) {
    throw new UnverifiableAvailabilityResponseError();
  }
  return {
    id: data.id,
    optionGroupId: data.optionGroupId,
    name: data.name,
    isAvailable: data.isAvailable,
  };
}

export function formatAvailabilityError(error: unknown): string {
  if (error instanceof UnverifiableAvailabilityResponseError) return 'La respuesta de disponibilidad no se puede verificar. No se aplicó ningún cambio.';
  if (error instanceof TypeError) return error.message;
  if (!(error instanceof ApiError)) return 'No fue posible cambiar la disponibilidad.';
  if (error.status === 403) return 'Sólo caja y administración pueden cambiar la disponibilidad.';
  if (error.status === 404) return 'El elemento ya no existe en el catálogo.';
  if (error.status === 409) return 'El elemento cambió en otro lugar. Actualiza la lista antes de intentarlo de nuevo.';
  if (error.status === 400) return 'La solicitud de disponibilidad no es válida.';
  if (error.status === 401) return 'Tu sesión venció. Vuelve a acceder.';
  if (error.status === 429) return 'Demasiados cambios. Inténtalo más tarde.';
  if (error.status === 0 || error.status === 503) return 'No fue posible cambiar la disponibilidad. Inténtalo de nuevo.';
  return 'No fue posible cambiar la disponibilidad.';
}
