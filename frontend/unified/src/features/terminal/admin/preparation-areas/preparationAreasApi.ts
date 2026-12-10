import { apiFetch } from '../../../../shared/api/client';

const ID = /^[1-9][0-9]{0,18}$/;

export type PreparationAreaCategory = { id: string; name: string; isActive: boolean };
export type PreparationArea = {
  id: string; name: string; isActive: boolean; categoryCount: string;
  categories: PreparationAreaCategory[];
};
export type PreparationAreaInput = { name?: string; isActive?: boolean; categoryIds?: string[] };

export class UnverifiablePreparationAreaError extends Error {
  constructor() { super('La respuesta de áreas de preparación no se puede verificar.'); this.name = 'UnverifiablePreparationAreaError'; }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function only(value: Record<string, unknown>, allowed: string[], required = allowed): boolean {
  return Object.keys(value).every((key) => allowed.includes(key)) && required.every((key) => Object.hasOwn(value, key));
}
function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}
function id(value: unknown): value is string { return typeof value === 'string' && ID.test(value); }
function count(value: unknown): value is string { return typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value); }

function parseCategory(value: unknown): PreparationAreaCategory {
  if (!record(value) || !only(value, ['id', 'name', 'isActive'])
    || !id(value.id) || !text(value.name, 120) || typeof value.isActive !== 'boolean') {
    throw new UnverifiablePreparationAreaError();
  }
  return { id: value.id, name: value.name, isActive: value.isActive };
}

function parseArea(value: unknown): PreparationArea {
  if (!record(value) || !only(value, ['id', 'name', 'isActive', 'categoryCount', 'categories'])
    || !id(value.id) || !text(value.name, 120) || typeof value.isActive !== 'boolean'
    || !count(value.categoryCount) || !Array.isArray(value.categories)) {
    throw new UnverifiablePreparationAreaError();
  }
  return {
    id: value.id, name: value.name, isActive: value.isActive,
    categoryCount: value.categoryCount, categories: value.categories.map(parseCategory),
  };
}

function parseData(value: unknown): unknown {
  if (!record(value) || !only(value, ['data'])) throw new UnverifiablePreparationAreaError();
  return value.data;
}

export async function listPreparationAreas(signal?: AbortSignal): Promise<PreparationArea[]> {
  const response = await apiFetch<unknown>('/admin/preparation-areas', { signal });
  if (!record(response) || !only(response, ['data']) || !Array.isArray(response.data)) {
    throw new UnverifiablePreparationAreaError();
  }
  return response.data.map(parseArea);
}

export async function createPreparationArea(input: PreparationAreaInput): Promise<PreparationArea> {
  const response = await apiFetch<unknown>('/admin/preparation-areas', {
    method: 'POST', body: { name: input.name, categoryIds: input.categoryIds ?? [] },
  });
  return parseArea(parseData(response));
}

export async function updatePreparationArea(idValue: string, input: PreparationAreaInput): Promise<PreparationArea> {
  if (!id(idValue)) throw new TypeError('Área no válida.');
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.isActive !== undefined) body.isActive = input.isActive;
  if (input.categoryIds !== undefined) body.categoryIds = input.categoryIds;
  if (Object.keys(body).length === 0) throw new TypeError('No hay cambios para el área.');
  const response = await apiFetch<unknown>(`/admin/preparation-areas/${idValue}`, { method: 'PATCH', body });
  return parseArea(parseData(response));
}

export async function deletePreparationArea(idValue: string): Promise<{ id: string; name: string }> {
  if (!id(idValue)) throw new TypeError('Área no válida.');
  const response = await apiFetch<unknown>(`/admin/preparation-areas/${idValue}`, {
    method: 'DELETE', body: {},
  });
  const data = parseData(response);
  if (!record(data) || !only(data, ['id', 'name']) || !id(data.id) || !text(data.name, 120)) {
    throw new UnverifiablePreparationAreaError();
  }
  return { id: data.id, name: data.name };
}
