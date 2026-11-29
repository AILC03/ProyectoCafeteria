import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminOptionGroupsPage } from './AdminOptionGroupsPage';

const group = { id: '4', name: 'Tamaño', pricingScope: 'GLOBAL', deletedAt: null } as const;
const milk = { id: '5', name: 'Leche', pricingScope: 'PER_PRODUCT', deletedAt: null } as const;
const value = { id: '6', optionGroupId: '4', name: 'Grande', globalSurchargeCents: '500', isAvailable: true, deletedAt: null };
const product = {
  id: '2', categoryId: '1', name: 'Café', description: null, basePriceCents: '4500', imageUrl: null,
  imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null,
  createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z',
};
const productB = {
  ...product, id: '3', name: 'Té', basePriceCents: '4000',
};

function page<T>(data: T[]) {
  return HttpResponse.json({ data, page: { limit: 20, nextCursor: null } });
}

function setup(overrides: { groups?: unknown[]; values?: unknown[] } = {}) {
  server.use(
    http.get('/api/v1/admin/option-groups', () => page(overrides.groups ?? [group, milk])),
    http.get('/api/v1/admin/option-values', () => page(overrides.values ?? [value])),
  );
}

beforeEach(() => setCsrfToken('option-groups-test'));
afterEach(() => invalidateCsrfToken());

describe('merged option groups page (FE-OPTION-GROUPS-MERGE)', () => {
  test('searches group names without case or accents and keeps values under their group', async () => {
    setup();
    render(<AdminOptionGroupsPage />);
    const search = await screen.findByRole('searchbox', { name: 'Buscar grupos' });
    expect(screen.getByRole('button', { name: /^Tamaño/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Leche/ })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'tamano' } });
    expect(screen.getByRole('button', { name: /^Tamaño/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Leche/ })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'LECHE' } });
    expect(screen.getByRole('button', { name: /^Leche/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tamaño/ })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(await screen.findByText('Ningún grupo coincide con la búsqueda.')).toBeInTheDocument();
  });

  test('expands a group as an accessible accordion with its existing values', async () => {
    setup();
    render(<AdminOptionGroupsPage />);
    const toggle = await screen.findByRole('button', { name: /^Tamaño/ });
    const panelId = toggle.getAttribute('aria-controls');
    expect(panelId).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(panelId!)).not.toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const region = screen.getByRole('region', { name: /^Tamaño/ });
    expect(region).toBeVisible();
    expect(within(region).getByText('Grande')).toBeVisible();
    expect(within(region).getByRole('button', { name: 'Añadir valor' })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(panelId!)).not.toBeVisible();
  });

  test('loads products only after opening the group dialog and associates a new group after POST then GET then PUT', async () => {
    const calls: string[] = [];
    let productReads = 0;
    let putBody: unknown = null;
    const existingGroup = { groupId: '3', minSelections: 0, maxSelections: 1, values: [{ valueId: '7', surchargeOverrideCents: null }] };
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => { productReads += 1; calls.push('GET_PRODUCTS'); return page([product]); }),
      http.post('/api/v1/admin/option-groups', async ({ request }) => {
        calls.push('POST_GROUP');
        expect(await request.json()).toEqual({ name: 'Extras', pricingScope: 'GLOBAL' });
        return HttpResponse.json({ data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null } }, { status: 201 });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => {
        calls.push('GET_CONFIGURATION');
        return HttpResponse.json({ data: { groups: [existingGroup] } });
      }),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        calls.push('PUT_CONFIGURATION');
        putBody = await request.json();
        return HttpResponse.json({ data: putBody });
      }),
    );
    render(<AdminOptionGroupsPage />);
    expect(await screen.findByRole('button', { name: /^Tamaño/ })).toBeInTheDocument();
    expect(productReads).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Añadir grupo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    expect(within(dialog).getByLabelText('Nombre del grupo')).toHaveFocus();
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    fireEvent.change(within(dialog).getByLabelText('Tipo de recargo'), { target: { value: 'GLOBAL' } });
    await within(dialog).findByRole('option', { name: 'Café' });
    expect(productReads).toBe(1);
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));

    await waitFor(() => expect(calls).toEqual(['GET_PRODUCTS', 'POST_GROUP', 'GET_CONFIGURATION', 'PUT_CONFIGURATION']));
    expect(putBody).toEqual({ groups: [existingGroup, { groupId: '9', minSelections: 0, maxSelections: 0, values: [] }] });
    expect(await screen.findByText('Grupo Extras creado y asociado al producto con sus límites objetivo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Extras/ })).toBeInTheDocument();
  });

  test('does not PUT when the selected product already contains the created group', async () => {
    let puts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null },
      }, { status: 201 })),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({
        data: { groups: [{ groupId: '9', minSelections: 0, maxSelections: 0, values: [] }] },
      })),
      http.put('/api/v1/admin/products/2/configuration', () => { puts += 1; return HttpResponse.json({ data: { groups: [] } }); }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));
    expect(await screen.findByText(/ya tenía el grupo/)).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  test('adds a value from the group accordion with a global surcharge in pesos', async () => {
    const bodies: unknown[] = [];
    setup();
    server.use(http.post('/api/v1/admin/option-groups/4/values', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({
        data: { id: '10', optionGroupId: '4', name: 'Mediano', globalSurchargeCents: '350', isAvailable: true, deletedAt: null },
      }, { status: 201 });
    }));
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Tamaño/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir valor a Tamaño' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del valor'), { target: { value: 'Mediano' } });
    fireEvent.change(within(dialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '3.50' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear valor' }));

    await waitFor(() => expect(bodies).toEqual([{ name: 'Mediano', isAvailable: true, globalSurchargeCents: '350' }]));
    expect(await screen.findByText('Valor Mediano añadido al grupo Tamaño y a los productos que lo usan.')).toBeInTheDocument();
    expect(screen.getByText('Mediano')).toBeVisible();
  });

  test('edits and deletes values while preserving group edit and deletion', async () => {
    let currentGroups: Array<Record<string, unknown>> = [{ ...group }, { ...milk }];
    let currentValues: Array<Record<string, unknown>> = [{ ...value }];
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.get('/api/v1/admin/option-groups', () => page(currentGroups)),
      http.get('/api/v1/admin/option-values', () => page(currentValues)),
      http.patch('/api/v1/admin/option-groups/4', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        const saved = { ...group, ...body };
        currentGroups = currentGroups.map((item) => item.id === '4' ? saved : item);
        return HttpResponse.json({ data: saved });
      }),
      http.patch('/api/v1/admin/option-values/6', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        expect(body).toEqual({ name: 'Enorme', isAvailable: true, globalSurchargeCents: '600' });
        const saved = { ...value, ...body };
        currentValues = currentValues.map((item) => item.id === '6' ? saved : item);
        return HttpResponse.json({ data: saved });
      }),
      http.delete('/api/v1/admin/option-values/6', () => {
        const saved = { ...value, deletedAt: '2026-11-29T12:00:00.000Z' };
        currentValues = [];
        return HttpResponse.json({ data: saved });
      }),
      http.delete('/api/v1/admin/option-groups/4', () => {
        const saved = { ...group, deletedAt: '2026-11-29T12:00:00.000Z' };
        currentGroups = currentGroups.filter((item) => item.id !== '4');
        currentValues = currentValues.filter((item) => item.optionGroupId !== '4');
        return HttpResponse.json({ data: saved });
      }),
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      render(<AdminOptionGroupsPage />);
      fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
      const groupDialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
      fireEvent.change(within(groupDialog).getByLabelText('Nombre del grupo'), { target: { value: 'Tamaño grande' } });
      fireEvent.click(within(groupDialog).getByRole('button', { name: 'Guardar grupo' }));
      expect(await screen.findByText('Grupo Tamaño grande guardado en el servidor.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /^Tamaño grande/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Editar valor Grande' }));
      const valueDialog = await screen.findByRole('dialog', { name: 'Editar valor Grande' });
      fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Enorme' } });
      fireEvent.change(within(valueDialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '6.00' } });
      fireEvent.click(within(valueDialog).getByRole('button', { name: 'Guardar valor' }));
      expect(await screen.findByText('Valor Enorme guardado en el servidor.')).toBeInTheDocument();

      expect(screen.getByRole('button', { name: 'Dar de baja valor Enorme' })).toHaveClass('admin-option-danger');
      fireEvent.click(screen.getByRole('button', { name: 'Dar de baja valor Enorme' }));
      expect(await screen.findByText('Valor Enorme dado de baja en el servidor.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Enorme')).not.toBeInTheDocument());

      fireEvent.click(screen.getByRole('button', { name: 'Dar de baja grupo Tamaño grande' }));
      expect(await screen.findByText('Grupo Tamaño grande dado de baja en el servidor.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Tamaño grande/ })).not.toBeInTheDocument());
    } finally {
      confirm.mockRestore();
    }
  });

  test('associates a group from edit with all current values and preserves other configuration', async () => {
    let putBody: unknown = null;
    const existingGroup = { groupId: '3', minSelections: 0, maxSelections: 1, values: [{ valueId: '7', surchargeOverrideCents: null }] };
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.patch('/api/v1/admin/option-groups/4', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json({ data: { ...group, ...body } });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: { groups: [existingGroup] } })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        putBody = await request.json();
        return HttpResponse.json({ data: putBody });
      }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    expect(await within(dialog).findByText('El producto no tiene este grupo; se añadirá con los límites indicados al guardar.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));

    await waitFor(() => expect(putBody).toEqual({
      groups: [existingGroup, {
        groupId: '4', minSelections: 0, maxSelections: 1,
        values: [{ valueId: '6', surchargeOverrideCents: null }],
      }],
    }));
    expect(await screen.findByText('Grupo Tamaño guardado y asociado al producto con sus límites.')).toBeInTheDocument();
  });

  test('updates min and max of an already associated group without changing its values', async () => {
    const otherGroup = { groupId: '3', minSelections: 0, maxSelections: 1, values: [{ valueId: '7', surchargeOverrideCents: null }] };
    const currentEntry = { groupId: '4', minSelections: 0, maxSelections: 1, values: [{ valueId: '6', surchargeOverrideCents: null }] };
    let putBody: unknown = null;
    let puts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.patch('/api/v1/admin/option-groups/4', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json({ data: { ...group, ...body } });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: { groups: [otherGroup, currentEntry] } })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        puts += 1;
        putBody = await request.json();
        return HttpResponse.json({ data: putBody });
      }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    expect(await within(dialog).findByText('Límites actuales del producto cargados.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Mínimo de selecciones'), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));

    await waitFor(() => expect(putBody).toEqual({
      groups: [otherGroup, { ...currentEntry, minSelections: 1, maxSelections: 1 }],
    }));
    expect(puts).toBe(1);
    expect(await screen.findByText(/Se actualizaron los límites del producto conservando sus valores/)).toBeInTheDocument();
  });

  test('validates min and max before updating an existing association', async () => {
    const unavailableValue = { id: '8', optionGroupId: '4', name: 'Pequeño', globalSurchargeCents: null, isAvailable: false, deletedAt: null };
    const currentEntry = {
      groupId: '4', minSelections: 0, maxSelections: 2,
      values: [{ valueId: '6', surchargeOverrideCents: null }, { valueId: '8', surchargeOverrideCents: null }],
    };
    let patches = 0;
    let puts = 0;
    setup({ values: [value, unavailableValue] });
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.patch('/api/v1/admin/option-groups/4', () => { patches += 1; return HttpResponse.json({ data: group }); }),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: { groups: [currentEntry] } })),
      http.put('/api/v1/admin/products/2/configuration', () => { puts += 1; return HttpResponse.json({ data: { groups: [currentEntry] } }); }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    await within(dialog).findByText('Límites actuales del producto cargados.');

    fireEvent.change(within(dialog).getByLabelText('Mínimo de selecciones'), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El mínimo no puede superar la cantidad actual de valores disponibles (1).');

    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El mínimo no puede ser mayor que el máximo.');

    fireEvent.change(within(dialog).getByLabelText('Mínimo de selecciones'), { target: { value: '0' } });
    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El máximo no puede superar la cantidad actual de valores asignados (2).');
    expect(patches).toBe(0);
    expect(puts).toBe(0);
  });

  test('blocks submit and limit fields while association limits are loading or failed', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.get('/api/v1/admin/option-groups/4', () => HttpResponse.json({ data: group })),
      http.get('/api/v1/admin/products/2/configuration', async () => { await gate; return HttpResponse.error(); }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });

    expect(await within(dialog).findByText('Consultando límites actuales del producto…')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Guardar grupo' })).toBeDisabled();
    expect(within(dialog).getByLabelText('Producto (opcional)')).toBeDisabled();
    expect(within(dialog).getByLabelText('Mínimo de selecciones')).toBeDisabled();
    expect(within(dialog).getByLabelText('Máximo de selecciones')).toBeDisabled();
    release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo completar la operación');
    expect(within(dialog).getByRole('button', { name: 'Guardar grupo' })).toBeDisabled();
    // Tras un error se permite elegir otro producto o quitar la asociación;
    // los límites y el guardado siguen bloqueados hasta reintentar.
    expect(within(dialog).getByLabelText('Producto (opcional)')).toBeEnabled();
    expect(within(dialog).getByLabelText('Mínimo de selecciones')).toBeDisabled();
    expect(within(dialog).getByLabelText('Máximo de selecciones')).toBeDisabled();
  });

  test('resets limits when switching to a product that does not have the group', async () => {
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product, productB])),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({
        data: { groups: [{ groupId: '4', minSelections: 1, maxSelections: 1, values: [{ valueId: '6' }] }] },
      })),
      http.get('/api/v1/admin/products/3/configuration', () => HttpResponse.json({ data: { groups: [] } })),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    expect(await within(dialog).findByText('Límites actuales del producto cargados.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Mínimo de selecciones')).toHaveValue(1);
    expect(within(dialog).getByLabelText('Máximo de selecciones')).toHaveValue(1);

    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '3' } });
    expect(await within(dialog).findByText('El producto no tiene este grupo; se añadirá con los límites indicados al guardar.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Mínimo de selecciones')).toHaveValue(0);
    expect(within(dialog).getByLabelText('Máximo de selecciones')).toHaveValue(1);
  });

  test('keeps per-product targets separate when propagating to two associated products', async () => {
    let configA: unknown = { groups: [] };
    let configB: unknown = { groups: [] };
    const putsA: unknown[] = [];
    const putsB: unknown[] = [];
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product, productB])),
      http.patch('/api/v1/admin/option-groups/4', async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json({ data: { ...group, ...body } });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: configA })),
      http.get('/api/v1/admin/products/3/configuration', () => HttpResponse.json({ data: configB })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        const body: unknown = await request.json();
        putsA.push(body);
        configA = body;
        return HttpResponse.json({ data: body });
      }),
      http.put('/api/v1/admin/products/3/configuration', async ({ request }) => {
        const body: unknown = await request.json();
        putsB.push(body);
        configB = body;
        return HttpResponse.json({ data: body });
      }),
      http.post('/api/v1/admin/option-groups/4/values', () => HttpResponse.json({
        data: { id: '10', optionGroupId: '4', name: 'Mediano', globalSurchargeCents: null, isAvailable: true, deletedAt: null },
      }, { status: 201 })),
    );
    render(<AdminOptionGroupsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar grupo Tamaño' }));
    let dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    expect(await within(dialog).findByText('El producto no tiene este grupo; se añadirá con los límites indicados al guardar.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Mínimo de selecciones'), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));
    await waitFor(() => expect(putsA).toHaveLength(1));
    expect(putsA[0]).toEqual({
      groups: [{ groupId: '4', minSelections: 1, maxSelections: 1, values: [{ valueId: '6', surchargeOverrideCents: null }] }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Editar grupo Tamaño' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar grupo Tamaño' });
    await within(dialog).findByRole('option', { name: 'Té' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '3' } });
    expect(await within(dialog).findByText('El producto no tiene este grupo; se añadirá con los límites indicados al guardar.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Mínimo de selecciones'), { target: { value: '0' } });
    fireEvent.change(within(dialog).getByLabelText('Máximo de selecciones'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar grupo' }));
    await waitFor(() => expect(putsB).toHaveLength(1));
    expect(putsB[0]).toEqual({
      groups: [{ groupId: '4', minSelections: 0, maxSelections: 1, values: [{ valueId: '6', surchargeOverrideCents: null }] }],
    });

    fireEvent.click(screen.getByRole('button', { name: /^Tamaño/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    const valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Tamaño' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Mediano' } });
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));
    await waitFor(() => expect(putsA).toHaveLength(2));
    await waitFor(() => expect(putsB).toHaveLength(2));

    const entryA = (putsA[1] as { groups: Array<Record<string, unknown>> }).groups.find((entry) => entry.groupId === '4');
    const entryB = (putsB[1] as { groups: Array<Record<string, unknown>> }).groups.find((entry) => entry.groupId === '4');
    expect(entryA).toMatchObject({
      minSelections: 1, maxSelections: 1,
      values: [{ valueId: '6' }, { valueId: '10' }],
    });
    expect(entryB).toMatchObject({
      minSelections: 0, maxSelections: 1,
      values: [{ valueId: '6' }, { valueId: '10' }],
    });
  });

  test('clamps a new group target on association and applies it as values are added', async () => {
    let persisted: unknown = { groups: [] };
    const putBodies: unknown[] = [];
    let valuePosts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null },
      }, { status: 201 })),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: persisted })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        const body: unknown = await request.json();
        putBodies.push(body);
        persisted = body;
        return HttpResponse.json({ data: body });
      }),
      http.post('/api/v1/admin/option-groups/9/values', async ({ request }) => {
        valuePosts += 1;
        const body = await request.json() as Record<string, unknown>;
        return HttpResponse.json({
          data: {
            id: String(9 + valuePosts), optionGroupId: '9', name: body.name,
            globalSurchargeCents: body.globalSurchargeCents, isAvailable: body.isAvailable, deletedAt: null,
          },
        }, { status: 201 });
      }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const groupDialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(groupDialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    fireEvent.change(within(groupDialog).getByLabelText('Mínimo de selecciones'), { target: { value: '3' } });
    fireEvent.change(within(groupDialog).getByLabelText('Máximo de selecciones'), { target: { value: '5' } });
    await within(groupDialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(groupDialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(groupDialog).getByRole('button', { name: 'Crear grupo' }));

    await waitFor(() => expect(putBodies).toHaveLength(1));
    expect(putBodies[0]).toEqual({
      groups: [{ groupId: '9', minSelections: 0, maxSelections: 0, values: [] }],
    });

    fireEvent.click(screen.getByRole('button', { name: /^Extras/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    let valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Extras' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Mediano' } });
    fireEvent.change(within(valueDialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '3.50' } });
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));
    await waitFor(() => expect(putBodies).toHaveLength(2));
    expect(putBodies[1]).toEqual({
      groups: [{
        groupId: '9', minSelections: 1, maxSelections: 1,
        values: [{ valueId: '10', surchargeOverrideCents: null }],
      }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Extras' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Grande' } });
    fireEvent.change(within(valueDialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '4.00' } });
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));
    await waitFor(() => expect(putBodies).toHaveLength(3));
    expect(putBodies[2]).toEqual({
      groups: [{
        groupId: '9', minSelections: 2, maxSelections: 2,
        values: [
          { valueId: '10', surchargeOverrideCents: null },
          { valueId: '11', surchargeOverrideCents: null },
        ],
      }],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Extras' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Agotado' } });
    fireEvent.click(within(valueDialog).getByLabelText('Disponible'));
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));
    await waitFor(() => expect(putBodies).toHaveLength(4));
    expect(putBodies[3]).toEqual({
      groups: [{
        groupId: '9', minSelections: 2, maxSelections: 3,
        values: [
          { valueId: '10', surchargeOverrideCents: null },
          { valueId: '11', surchargeOverrideCents: null },
          { valueId: '12', surchargeOverrideCents: null },
        ],
      }],
    });
  });

  test('propagates a new value to a product associated in this session without duplicating the group', async () => {
    let persisted: unknown = { groups: [] };
    const putBodies: unknown[] = [];
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null },
      }, { status: 201 })),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: persisted })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        const body: unknown = await request.json();
        putBodies.push(body);
        persisted = body;
        return HttpResponse.json({ data: body });
      }),
      http.post('/api/v1/admin/option-groups/9/values', () => HttpResponse.json({
        data: { id: '10', optionGroupId: '9', name: 'Mediano', globalSurchargeCents: '350', isAvailable: true, deletedAt: null },
      }, { status: 201 })),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const groupDialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(groupDialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(groupDialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(groupDialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(groupDialog).getByRole('button', { name: 'Crear grupo' }));
    expect(await screen.findByText('Grupo Extras creado y asociado al producto con sus límites objetivo.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Extras/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    const valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Extras' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Mediano' } });
    fireEvent.change(within(valueDialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '3.50' } });
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));

    await waitFor(() => expect(putBodies).toHaveLength(2));
    expect(putBodies[1]).toEqual({
      groups: [{
        groupId: '9', minSelections: 0, maxSelections: 1,
        values: [{ valueId: '10', surchargeOverrideCents: null }],
      }],
    });
    expect(await screen.findByText('Valor Mediano añadido al grupo Extras y a los productos que lo usan.')).toBeInTheDocument();
  });

  test('does not PUT again when a propagated value already exists in the product configuration', async () => {
    let persisted: unknown = { groups: [] };
    let puts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null },
      }, { status: 201 })),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: persisted })),
      http.put('/api/v1/admin/products/2/configuration', async ({ request }) => {
        const body: unknown = await request.json();
        puts += 1;
        persisted = body;
        return HttpResponse.json({ data: body });
      }),
      http.post('/api/v1/admin/option-groups/9/values', () => HttpResponse.json({
        data: { id: '10', optionGroupId: '9', name: 'Mediano', globalSurchargeCents: '350', isAvailable: true, deletedAt: null },
      }, { status: 201 })),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const groupDialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(groupDialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(groupDialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(groupDialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(groupDialog).getByRole('button', { name: 'Crear grupo' }));
    expect(await screen.findByText('Grupo Extras creado y asociado al producto con sus límites objetivo.')).toBeInTheDocument();

    persisted = { groups: [{
      groupId: '9', minSelections: 0, maxSelections: 1,
      values: [{ valueId: '10', surchargeOverrideCents: null }],
    }] };
    fireEvent.click(screen.getByRole('button', { name: /^Extras/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Añadir valor' }));
    const valueDialog = await screen.findByRole('dialog', { name: 'Añadir valor a Extras' });
    fireEvent.change(within(valueDialog).getByLabelText('Nombre del valor'), { target: { value: 'Mediano' } });
    fireEvent.change(within(valueDialog).getByLabelText(/^Recargo global en pesos/), { target: { value: '3.50' } });
    fireEvent.click(within(valueDialog).getByRole('button', { name: 'Crear valor' }));

    expect(await screen.findByText('Valor Mediano añadido al grupo Extras y a los productos que lo usan.')).toBeInTheDocument();
    expect(puts).toBe(1);
  });

  test('verifies the affected product configuration before clearing an uncertain association PUT', async () => {
    let posts = 0;
    let puts = 0;
    let configurationReads = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => {
        posts += 1;
        return HttpResponse.json({ data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null } }, { status: 201 });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => {
        configurationReads += 1;
        return HttpResponse.json({ data: { groups: [] } });
      }),
      http.put('/api/v1/admin/products/2/configuration', () => {
        puts += 1;
        return HttpResponse.error();
      }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));

    expect(await screen.findByText(/No repitas su alta/)).toBeInTheDocument();
    expect(configurationReads).toBe(1);
    expect(puts).toBe(1);
    expect(screen.getByRole('button', { name: 'Añadir grupo' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Consultar listas y configuraciones' }));
    expect(await screen.findByText(/Listas y configuración del producto verificadas/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Añadir grupo' })).toBeEnabled();
    expect(configurationReads).toBe(2);
    expect(posts).toBe(1);
    expect(puts).toBe(1);
  });

  test('keeps writes blocked when the uncertain association verification read fails', async () => {
    let configurationReads = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null },
      }, { status: 201 })),
      http.get('/api/v1/admin/products/2/configuration', () => {
        configurationReads += 1;
        return configurationReads === 1 ? HttpResponse.json({ data: { groups: [] } }) : HttpResponse.error();
      }),
      http.put('/api/v1/admin/products/2/configuration', () => HttpResponse.error()),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));
    expect(await screen.findByText(/No repitas su alta/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Consultar listas y configuraciones' }));
    expect(await screen.findByText('No se pudo completar la operación. Comprueba el estado en el servidor antes de repetirla.')).toBeInTheDocument();
    expect(configurationReads).toBe(2);
    expect(screen.getByRole('button', { name: 'Añadir grupo' })).toBeDisabled();
    expect(screen.getByText(/Resultado incierto/)).toBeInTheDocument();
  });

  test('treats an unverifiable group POST as uncertain and blocks repetition until the list is reloaded', async () => {
    let posts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => { posts += 1; return HttpResponse.error(); }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    let dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Resultado incierto'));
    expect(within(dialog).getByRole('button', { name: 'Crear grupo' })).toBeDisabled();
    expect(posts).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Consultar listas y configuraciones' }));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Crear grupo' })).toBeEnabled());
    expect(posts).toBe(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Añadir grupo' }));
    dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    expect(dialog).toBeInTheDocument();
  });

  test('keeps the created group visible and never repeats its POST when the association PUT fails', async () => {
    let posts = 0;
    let puts = 0;
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', () => {
        posts += 1;
        return HttpResponse.json({ data: { id: '9', name: 'Extras', pricingScope: 'GLOBAL', deletedAt: null } }, { status: 201 });
      }),
      http.get('/api/v1/admin/products/2/configuration', () => HttpResponse.json({ data: { groups: [] } })),
      http.put('/api/v1/admin/products/2/configuration', () => {
        puts += 1;
        return HttpResponse.json({ status: 409, code: 'CONFLICT', title: 'Conflicto' }, { status: 409 });
      }),
    );
    render(<AdminOptionGroupsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir grupo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    await within(dialog).findByRole('option', { name: 'Café' });
    fireEvent.change(within(dialog).getByLabelText('Producto (opcional)'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/El grupo Extras ya se creó y aparece en la lista/);
    expect(alert).toHaveTextContent(/No repitas su alta/);
    expect(screen.getByRole('button', { name: /^Extras/ })).toBeInTheDocument();
    expect(posts).toBe(1);
    expect(puts).toBe(1);
  });

  test('blocks dialog close during a write and restores focus when closing with Escape while idle', async () => {
    let posts = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    setup();
    server.use(
      http.get('/api/v1/admin/products', () => page([product])),
      http.post('/api/v1/admin/option-groups', async () => { posts += 1; await gate; return HttpResponse.error(); }),
    );
    render(<AdminOptionGroupsPage />);
    const opener = await screen.findByRole('button', { name: 'Añadir grupo' });
    opener.focus();
    fireEvent.click(opener);
    let dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    expect(within(dialog).getByLabelText('Nombre del grupo')).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();

    fireEvent.click(opener);
    dialog = await screen.findByRole('dialog', { name: 'Añadir grupo de opciones' });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extras' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));
    await waitFor(() => expect(posts).toBe(1));
    expect(within(dialog).queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(dialog.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Añadir grupo de opciones' })).toBeInTheDocument();
    release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Resultado incierto');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
