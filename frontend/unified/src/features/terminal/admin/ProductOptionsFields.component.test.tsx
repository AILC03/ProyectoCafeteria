import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { server } from '../../../test/server';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { ProductOptionsFields } from './ProductOptionsFields';
import type { AdminConfiguration } from './adminApi';

const group = { id: '1', name: 'Leche', pricingScope: 'PER_PRODUCT', deletedAt: null };
const option = { id: '2', optionGroupId: '1', name: 'Avena', globalSurchargeCents: null, isAvailable: true, deletedAt: null };
const page = (data: unknown[], nextCursor: string | null = null) => HttpResponse.json({ data, page: { limit: 20, nextCursor } });
beforeEach(() => {
  setCsrfToken('test-options');
  server.use(http.get('/api/v1/admin/option-groups', () => page([group])), http.get('/api/v1/admin/option-values', () => page([option])));
});
afterEach(() => invalidateCsrfToken());
function Harness({ initial = { groups: [] }, save = vi.fn() }: { initial?: AdminConfiguration; save?: (value: AdminConfiguration) => void }) {
  const [value, setValue] = useState(initial);
  const [blocked, setBlocked] = useState(true);
  return <form onSubmit={(event) => { event.preventDefault(); if (!blocked) save(value); }}>
    <ProductOptionsFields value={value} onChange={setValue} onBlocked={setBlocked} />
    <button disabled={blocked}>Guardar prueba</button>
  </form>;
}

test('loads all pages and uses normal controls, preserving overrides and missing references', async () => {
  const queries: string[] = [];
  server.use(http.get('/api/v1/admin/option-groups', ({ request }) => {
    const cursor = new URL(request.url).searchParams.get('cursor'); queries.push(cursor ?? 'first');
    return cursor === null ? page([], 'next') : page([group]);
  }));
  const save = vi.fn();
  const initial: AdminConfiguration = { groups: [{ groupId: '1', minSelections: 0, maxSelections: 1, values: [{ valueId: '2', surchargeOverrideCents: '1250' }, { valueId: '99', surchargeOverrideCents: '500' }] }, { groupId: '88', minSelections: 0, maxSelections: 0, values: [] }] };
  render(<Harness initial={initial} save={save} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  expect(queries).toEqual(['first', 'next']);
  expect(screen.getByLabelText(/Recargo en pesos para Avena/)).toHaveValue('12.50');
  expect(screen.getByText('Referencia no disponible; desmarca para retirarla explícitamente.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).toHaveBeenLastCalledWith(initial);
  fireEvent.change(screen.getByLabelText(/Recargo en pesos para Avena/), { target: { value: '15.25' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save.mock.lastCall?.[0].groups[0].values[0].surchargeOverrideCents).toBe('1525');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Valor ID 99' }));
  fireEvent.click(screen.getByRole('button', { name: 'Retirar grupo 88' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save.mock.lastCall?.[0].groups).toHaveLength(1);
  expect(save.mock.lastCall?.[0].groups[0].values).toHaveLength(1);
});

test('shows the associated group as selected and marks it instead of offering a duplicate', async () => {
  const initial: AdminConfiguration = {
    groups: [{ groupId: '1', minSelections: 0, maxSelections: 1, values: [{ valueId: '2' }] }],
  };
  render(<Harness initial={initial} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  const select = screen.getByLabelText('Grupo de opciones');
  expect(select).toHaveValue('1');
  expect(screen.getByRole('option', { name: 'Leche · ya asociado' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Grupo ya asociado' })).toBeDisabled();
  expect(screen.getByText('Este grupo ya está asociado al producto. Edita sus valores y límites abajo.')).toBeInTheDocument();
});

test('failed or cyclic reference pagination cannot enable saving and supports explicit reload', async () => {
  server.use(http.get('/api/v1/admin/option-values', () => page([], 'same')));
  render(<Harness />);
  expect(await screen.findByRole('alert')).toHaveTextContent('cursor repetido');
  expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeDisabled();
  server.use(http.get('/api/v1/admin/option-values', () => page([option])));
  fireEvent.click(screen.getByRole('button', { name: 'Consultar grupos y valores antes de continuar' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
});

test('creates and selects a group and value with contract-compatible per-product surcharge', async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post('/api/v1/admin/option-groups', async ({ request }) => {
      bodies.push(await request.json()); return HttpResponse.json({ data: { ...group, id: '3', name: 'Tamaño' } }, { status: 201 });
    }),
    http.post('/api/v1/admin/option-groups/3/values', async ({ request }) => {
      bodies.push(await request.json()); return HttpResponse.json({ data: { ...option, id: '4', optionGroupId: '3', name: 'Grande' } }, { status: 201 });
    }),
  );
  const save = vi.fn(); render(<Harness save={save} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Grupo de opciones'), { target: { value: '__new__' } });
  fireEvent.change(screen.getByLabelText('Nombre del grupo'), { target: { value: 'Tamaño' } });
  fireEvent.change(screen.getByLabelText('Tipo de recargo'), { target: { value: 'PER_PRODUCT' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear grupo' }));
  await waitFor(() => expect(screen.getByLabelText('Grupo de opciones')).toHaveValue('3'));
  fireEvent.click(screen.getByRole('button', { name: 'Agregar grupo' }));
  fireEvent.change(screen.getByLabelText('Nombre del nuevo valor para Tamaño'), { target: { value: 'Grande' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear valor' }));
  expect(await screen.findByLabelText(/Recargo en pesos para Grande/)).toHaveValue('0');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).toHaveBeenLastCalledWith({ groups: [{ groupId: '3', minSelections: 0, maxSelections: 1, values: [{ valueId: '4', surchargeOverrideCents: '0' }] }] });
  expect(bodies).toEqual([{ name: 'Tamaño', pricingScope: 'PER_PRODUCT' }, { name: 'Grande', isAvailable: true, globalSurchargeCents: null }]);
});

test('uncertain group creation locks writes until reference read succeeds, never automatically retries', async () => {
  let posts = 0;
  server.use(http.post('/api/v1/admin/option-groups', () => { posts++; return HttpResponse.error(); }));
  render(<Harness />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Grupo de opciones'), { target: { value: '__new__' } });
  fireEvent.change(screen.getByLabelText('Nombre del grupo'), { target: { value: 'Tamaño' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear grupo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Resultado incierto');
  expect(screen.getByRole('button', { name: 'Crear grupo' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeDisabled();
  expect(posts).toBe(1);
});

test('global surcharge is an explicit shared-value write, not a product override', async () => {
  const patches: unknown[] = [];
  server.use(
    http.get('/api/v1/admin/option-groups', () => page([{ ...group, pricingScope: 'GLOBAL' }])),
    http.get('/api/v1/admin/option-values', () => page([{ ...option, globalSurchargeCents: '500' }])),
    http.patch('/api/v1/admin/option-values/2', async ({ request }) => {
      patches.push(await request.json()); return HttpResponse.json({ data: { ...option, globalSurchargeCents: '750' } });
    }),
  );
  const save = vi.fn();
  const initial: AdminConfiguration = { groups: [{ groupId: '1', minSelections: 0, maxSelections: 1, values: [{ valueId: '2' }] }] };
  render(<Harness initial={initial} save={save} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  expect(screen.queryByLabelText(/Recargo en pesos para Avena/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Recargo global en pesos de Avena'), { target: { value: '7.50' } });
  expect(patches).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar recargo de Avena' }));
  await waitFor(() => expect(patches).toEqual([{ globalSurchargeCents: '750' }]));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).toHaveBeenLastCalledWith(initial);
});

test('invalid surcharge and incompatible selection limits prevent submission', async () => {
  const save = vi.fn();
  render(<Harness initial={{ groups: [{ groupId: '1', minSelections: 0, maxSelections: 1, values: [{ valueId: '2', surchargeOverrideCents: '0' }] }] }} save={save} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText(/Recargo en pesos para Avena/), { target: { value: '1.234' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/Recargo en pesos para Avena/), { target: { value: '1.25' } });
  fireEvent.change(screen.getByLabelText('Mínimo de selecciones'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).not.toHaveBeenCalled();
});

test('minimum counts only selected available values and never silently removes missing or retired selections', async () => {
  server.use(http.get('/api/v1/admin/option-values', () => page([
    option,
    { ...option, id: '3', name: 'Agotada', isAvailable: false },
    { ...option, id: '4', name: 'Retirada', deletedAt: '2026-01-01T12:00:00.000Z' },
  ])));
  const save = vi.fn();
  const initial: AdminConfiguration = { groups: [{ groupId: '1', minSelections: 2, maxSelections: 4, values: ['2', '3', '4', '99'].map((valueId) => ({ valueId, surchargeOverrideCents: '0' })) }] };
  render(<Harness initial={initial} save={save} />);
  expect(await screen.findByText(/El mínimo requiere 2 valores seleccionados disponibles; hay 1/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeDisabled();
  expect(screen.getByLabelText('Mínimo de selecciones')).toBeInvalid();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Mínimo de selecciones'), { target: { value: '1' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar prueba' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Guardar prueba' }));
  expect(save).toHaveBeenLastCalledWith({ groups: [{ ...initial.groups[0], minSelections: 1 }] });
});
