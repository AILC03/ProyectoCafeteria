import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestRouter } from '../../../app/router';
import { invalidateCsrfToken } from '../../../shared/api/client';
import { clearIdempotencyOperations } from '../../../shared/api/idempotency';
import { SessionProvider } from '../../../shared/auth/SessionProvider';
import { POS_CUSTOMER_DRAFT_KEY } from '../../../shared/storage';
import { server } from '../../../test/server';

const cajero = { id: '2', name: 'Cajero Uno', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };
const customerPhone = '+526641111501';
const product = {
  id: '10',
  categoryId: '1',
  name: 'Latte',
  description: null,
  imageUrl: null,
  isAvailable: true,
  basePriceCents: '6500',
};
const options = [{
  id: 'g-size',
  name: 'Tamaño',
  pricingScope: 'PER_PRODUCT',
  minSelections: 1,
  maxSelections: 1,
  values: [{ id: '5', name: 'Mediano', surchargeCents: '0', isAvailable: true }],
}];
const pendingOrder = {
  id: '7',
  folio: 'A000007',
  source: 'CASHIER',
  status: 'PENDIENTE_PAGO',
  paymentMethod: 'CASH',
  totalCents: '6500',
  customerId: '10',
  customerName: 'Cliente Uno',
  guestName: null,
  paymentExpiresAt: '2099-01-01T12:30:00.000Z',
  paidAt: null,
  readyAt: null,
  readyByEmployeeId: null,
  createdAt: '2099-01-01T12:00:00.000Z',
  items: [{
    id: '1', productId: '10', productName: 'Latte', basePriceCents: '6500', unitPriceCents: '6500',
    quantity: 1, lineTotalCents: '6500', options: [],
  }],
};
const openCashSession = {
  id: '1',
  employeeId: '2',
  openedAt: '2099-01-01T12:00:00.000Z',
  closedAt: null,
  closedByEmployeeId: null,
  exceptionalCloseReason: null,
  openingAmountCents: '0',
  expectedCashCents: null,
  countedCashCents: null,
  differenceCents: null,
  cashSalesCents: '0',
  successfulPayments: '0',
  computedExpectedCashCents: '0',
};
const paidResult = {
  payment: {
    id: '8', orderId: '7', method: 'CASH', status: 'SUCCEEDED', amountCents: '6500', currency: 'MXN',
    cashierId: '2', cashSessionId: '1', cashReceivedCents: '7000', changeCents: '500',
    confirmedAt: '2099-01-01T12:00:00.000Z',
  },
  sale: { id: '9', saleNumber: 'V000009', orderId: '7', paymentId: '8', totalCents: '6500', soldAt: '2099-01-01T12:00:00.000Z' },
  order: { id: '7', folio: 'A000007', status: 'EN_PREPARACION', paidAt: '2099-01-01T12:00:00.000Z' },
  ticket: { saleId: '9', path: '/api/v1/sales/9/ticket' },
};

function renderPos() {
  return render(
    <SessionProvider>
      <RouterProvider router={createTestRouter(['/terminal/pos'])} />
    </SessionProvider>,
  );
}

/** La caja se confirma por API: espera a que el catálogo quede habilitado. */
async function addLatteToOrder(): Promise<void> {
  const product = await screen.findByRole('button', { name: /Personalizar.*Latte/ });
  await waitFor(() => expect(product).toBeEnabled());
  fireEvent.click(product);
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar personalización' }));
}

async function acceptCustomerFromList(name = 'Cliente Uno'): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: 'Buscar cliente' }));
  const dialog = await screen.findByRole('dialog', { name: 'Buscar cliente' });
  const list = await within(dialog).findByRole('list', { name: 'Clientes encontrados' });
  fireEvent.click(within(list).getByRole('button', { name: new RegExp(name) }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aceptar' }));
}

beforeEach(() => {
  sessionStorage.setItem(
    POS_CUSTOMER_DRAFT_KEY,
    JSON.stringify({ version: 1, customerNumber: null, guestName: 'Invitado prueba' }),
  );
  server.use(
    http.get('/api/v1/auth/me', () => HttpResponse.json({ data: cajero })),
    http.get('/api/v1/auth/csrf', () => HttpResponse.json({ data: { csrfToken: 'csrf-test' } })),
    http.get('/api/v1/categories', () => HttpResponse.json({ data: [], page: { limit: 100, nextCursor: null } })),
    http.get('/api/v1/products', () => HttpResponse.json({ data: [product], page: { limit: 100, nextCursor: null } })),
    http.get('/api/v1/products/10', () => HttpResponse.json({ data: product })),
    http.get('/api/v1/products/10/options', () => HttpResponse.json({ data: options })),
    http.get('/api/v1/cash-sessions/current', () => HttpResponse.json({ data: openCashSession })),
    http.post('/api/v1/cashier/customers/list', () => HttpResponse.json({
      data: [{ id: '10', name: 'Cliente Uno', customerNumber: 'C10', phone: customerPhone }],
    })),
  );
});

afterEach(() => {
  invalidateCsrfToken();
  clearIdempotencyOperations();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Terminal POS (TASK-14)', () => {
  test('lets the cashier open their own caja before taking orders', async () => {
    server.use(
      http.get('/api/v1/cash-sessions/current', () => HttpResponse.json({ data: null })),
      http.post('/api/v1/cash-sessions', () => HttpResponse.json({ data: openCashSession }, { status: 201 })),
    );
    renderPos();

    const product = await screen.findByRole('button', { name: /Personalizar.*Latte/ });
    expect(await screen.findByRole('heading', { name: 'Caja cerrada' })).toBeInTheDocument();
    expect(
      await screen.findByText(/La toma de órdenes está bloqueada hasta que haya una caja abierta/),
    ).toBeInTheDocument();
    expect(product).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Fondo inicial (MXN)'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }));

    const closeButton = await screen.findByRole('button', { name: 'Cerrar caja' });
    await waitFor(() => expect(closeButton).toBeEnabled());
    await waitFor(() => expect(product).toBeEnabled());
  });

  test('closes the caja from POS and blocks ordering afterwards', async () => {
    server.use(
      http.post('/api/v1/cash-sessions/1/close', () =>
        HttpResponse.json({
          data: {
            ...openCashSession,
            closedAt: '2099-01-01T13:00:00.000Z',
            closedByEmployeeId: '2',
            expectedCashCents: '0',
            countedCashCents: '0',
            differenceCents: '0',
          },
        }),
      ),
    );
    renderPos();
    const closeButton = await screen.findByRole('button', { name: 'Cerrar caja' });
    await waitFor(() => expect(closeButton).toBeEnabled());

    fireEvent.click(closeButton);
    fireEvent.change(await screen.findByLabelText('Efectivo contado (MXN)'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre' }));

    expect(await screen.findByText('No hay una caja abierta.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Personalizar.*Latte/ })).toBeDisabled();
  });

  test('keeps the product catalog usable when only category loading fails', async () => {
    server.use(http.get('/api/v1/categories', () => HttpResponse.json({ code: 'TEMPORARY' }, { status: 503 })));
    renderPos();
    const product = await screen.findByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ });
    await waitFor(() => expect(product).toBeEnabled());
    expect(screen.getByText(/No se pudieron cargar las categorías/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar categorías' })).toBeEnabled();
  });

  test('filters API categories and products without enabling unavailable items or losing accessible price', async () => {
    const longName = 'Flat White de Especialidad Tostado Medio Origen Único Chiapas';
    server.use(
      http.get('/api/v1/categories', () => HttpResponse.json({ data: [
        { id: '1', name: 'Café' }, { id: '2', name: 'Panadería' },
      ], page: { limit: 100, nextCursor: null } })),
      http.get('/api/v1/products', () => HttpResponse.json({ data: [
        product,
        { ...product, id: '11', name: longName, imageUrl: null },
        { ...product, id: '12', name: 'Agotado', isAvailable: false },
        { ...product, id: '13', categoryId: '2', name: 'Croissant' },
      ], page: { limit: 100, nextCursor: null } })),
    );
    renderPos();
    const catalog = await screen.findByRole('region', { name: 'Productos disponibles' });
    const longProduct = await within(catalog).findByRole('button', { name: new RegExp(`Personalizar.*${longName}.*\\$65\\.00`) });
    await waitFor(() => expect(longProduct).toBeEnabled());
    expect(within(catalog).getByRole('button', { name: /Personalizar.*Agotado.*\$65\.00/ })).toBeDisabled();
    expect(within(catalog).getAllByText('Sin imagen')).toHaveLength(4);
    fireEvent.click(within(catalog).getByRole('button', { name: 'Panadería' }));
    expect(within(catalog).queryByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ })).not.toBeInTheDocument();
    expect(within(catalog).getByRole('button', { name: /Personalizar.*Croissant.*\$65\.00/ })).toBeVisible();
    fireEvent.change(within(catalog).getByRole('searchbox', { name: 'Buscar productos' }), { target: { value: 'ninguno' } });
    expect(within(catalog).getByText('No se encontraron productos')).toBeInTheDocument();
    fireEvent.click(within(catalog).getByRole('button', { name: 'Todas' }));
    fireEvent.change(within(catalog).getByRole('searchbox', { name: 'Buscar productos' }), { target: { value: 'Latte' } });
    expect(within(catalog).getByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ })).toBeVisible();
  });

  test('requires a registered customer or a non-empty guest name before creating an order', async () => {
    sessionStorage.clear();
    renderPos();
    await addLatteToOrder();
    expect(await screen.findByText('Sin cliente asignado (obligatorio).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear orden pendiente' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Invitado' }));
    const accept = await screen.findByRole('button', { name: 'Aceptar' });
    expect(accept).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nombre del invitado'), { target: { value: '   ' } });
    expect(accept).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nombre del invitado'), { target: { value: 'Ana' } });
    expect(accept).toBeEnabled();
    fireEvent.click(accept);

    expect(await screen.findByText('Invitado: Ana')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear orden pendiente' })).toBeEnabled();
  });

  test('loads registered customers and filters them by name while typing', async () => {
    server.use(
      http.post('/api/v1/cashier/customers/list', () => HttpResponse.json({
        data: [
          { id: '10', name: 'Cliente Uno', customerNumber: 'C10', phone: customerPhone },
          { id: '11', name: 'Ana Dos', customerNumber: 'C11', phone: '+526642222222' },
        ],
      })),
    );
    renderPos();
    fireEvent.click(await screen.findByRole('button', { name: 'Buscar cliente' }));
    const dialog = await screen.findByRole('dialog', { name: 'Buscar cliente' });
    expect(await within(dialog).findByRole('button', { name: /Cliente Uno/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Ana Dos/ })).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Nombre o número de cliente'), {
      target: { value: 'ana' },
    });
    expect(within(dialog).getByRole('button', { name: /Ana Dos/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Cliente Uno/ })).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Nombre o número de cliente'), {
      target: { value: '2222' },
    });
    expect(within(dialog).getByRole('button', { name: /Ana Dos/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Cliente Uno/ })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Ana Dos/ }));
    expect(within(dialog).getByLabelText('Nombre confirmado por el cliente')).toHaveValue('Ana Dos');
  });

  test('creates a pending cashier order with a searched customer and no payment claim', async () => {
    let orderBody: unknown;
    let orderKey: string | undefined;
    let patchBody: unknown;
    let cashChecks = 0;
    server.use(
      http.get('/api/v1/cash-sessions/current', () => {
        cashChecks += 1;
        return HttpResponse.json({
          data: cashChecks === 1 ? openCashSession : { ...openCashSession, employeeId: '99' },
        });
      }),
      http.post('/api/v1/cashier/orders', async ({ request }) => {
        orderBody = await request.json();
        orderKey = request.headers.get('Idempotency-Key') ?? undefined;
        expect(request.headers.get('X-CSRF-Token')).toBe('csrf-test');
        return HttpResponse.json({ data: pendingOrder }, { status: 201 });
      }),
      http.patch('/api/v1/cashier/orders/7/customer', async ({ request }) => {
        patchBody = await request.json();
        return HttpResponse.json({ data: pendingOrder });
      }),
    );

    renderPos();
    await screen.findByRole('heading', { name: 'Punto de venta' });
    expect(await screen.findByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ })).toBeInTheDocument();
    await addLatteToOrder();
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();

    await acceptCustomerFromList();

    fireEvent.click(screen.getByRole('button', { name: 'Crear orden pendiente' }));
    expect(await screen.findByRole('heading', { name: 'Cobro en efectivo' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Efectivo recibido (MXN)'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y cobrar' }));
    expect(await screen.findByText(/Sólo el responsable de la caja abierta puede cobrar/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText(/Orden A000007 creada/)).toBeInTheDocument();
    expect(orderBody).toEqual({
      paymentMethod: 'CASH',
      items: [{ productId: '10', quantity: 1, optionValueIds: ['5'] }],
      customer: { identifier: customerPhone, confirmedName: 'Cliente Uno' },
    });
    expect(orderKey).toMatch(/^[0-9a-f-]{36}$/i);
    expect(screen.getByText('Crear la orden no confirma el pago ni genera un QR.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Asociar cliente' }));
    expect(await screen.findByText('Cliente asociado a la orden A000007.')).toBeInTheDocument();
    expect(patchBody).toEqual({ identifier: customerPhone, confirmedName: 'Cliente Uno' });
  });

  test('restores the selected customer after a remount and includes it in the order', async () => {
    let orderBody: unknown;
    let searches = 0;
    server.use(
      http.post('/api/v1/cashier/customers/search', () => {
        searches += 1;
        return HttpResponse.json({
          data: { id: '10', name: 'Cliente Uno', customerNumber: 'C10', phone: customerPhone },
        });
      }),
      http.post('/api/v1/cashier/customers/list', () => {
        searches += 1;
        return HttpResponse.json({
          data: [{ id: '10', name: 'Cliente Uno', customerNumber: 'C10', phone: customerPhone }],
        });
      }),
      http.post('/api/v1/cashier/orders', async ({ request }) => {
        orderBody = await request.json();
        return HttpResponse.json({ data: pendingOrder }, { status: 201 });
      }),
      http.post('/api/v1/payments/cash', () =>
        HttpResponse.json({ code: 'DEPENDENCY_UNAVAILABLE' }, { status: 503 })),
    );

    const first = renderPos();
    await addLatteToOrder();
    await acceptCustomerFromList();
    expect(await screen.findByText(`Cliente: Cliente Uno (${customerPhone})`)).toBeInTheDocument();
    first.unmount();

    renderPos();
    expect(await screen.findByText(`Cliente: Cliente Uno (${customerPhone})`)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Crear orden pendiente' }));
    fireEvent.change(await screen.findByLabelText('Efectivo recibido (MXN)'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y cobrar' }));
    await waitFor(() => expect(orderBody).toBeDefined());
    expect(orderBody).toEqual({
      paymentMethod: 'CASH',
      items: [{ productId: '10', quantity: 1, optionValueIds: ['5'] }],
      customer: { identifier: customerPhone, confirmedName: 'Cliente Uno' },
    });
    expect(searches).toBeGreaterThanOrEqual(2);
  });

  test('creates and charges from the checkout dialog only when cash covers the total', async () => {
    let paymentBody: unknown;
    let paymentKey: string | undefined;
    server.use(
      http.post('/api/v1/cashier/orders', () => HttpResponse.json({ data: pendingOrder }, { status: 201 })),
      http.get('/api/v1/cash-sessions/current', () => HttpResponse.json({ data: openCashSession })),
      http.post('/api/v1/payments/cash', async ({ request }) => {
        paymentBody = await request.json();
        paymentKey = request.headers.get('idempotency-key') ?? undefined;
        return HttpResponse.json({ data: paidResult }, { status: 201 });
      }),
      http.get('/api/v1/sales/9/ticket', () => HttpResponse.json({
        data: {
          saleId: '9', saleNumber: 'V000009', orderFolio: 'A000007', soldAt: '2099-01-01T12:00:00.000Z',
          currency: 'MXN', totalCents: '6500', cashReceivedCents: '7000', changeCents: '500',
          items: [{ productName: 'Latte', quantity: 1, unitPriceCents: '6500', lineTotalCents: '6500' }],
          registration: null,
        },
      })),
    );

    renderPos();
    await addLatteToOrder();
    fireEvent.click(screen.getByRole('button', { name: 'Crear orden pendiente' }));
    expect(await screen.findByRole('heading', { name: 'Cobro en efectivo' })).toBeInTheDocument();

    const accept = screen.getByRole('button', { name: 'Aceptar y cobrar' });
    expect(accept).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Efectivo recibido (MXN)'), { target: { value: '60' } });
    expect(accept).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Efectivo recibido (MXN)'), { target: { value: '70' } });
    expect(accept).toBeEnabled();
    fireEvent.click(accept);

    expect(await screen.findByRole('dialog', { name: 'Pago confirmado' })).toBeInTheDocument();
    const completed = screen.getByRole('dialog', { name: 'Pago confirmado' });
    expect(within(completed).getByText('Compra confirmada')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Pago confirmado' })).toBeInTheDocument();
    fireEvent.click(document.querySelector('.pos-dialog-backdrop')!);
    expect(screen.getByRole('dialog', { name: 'Pago confirmado' })).toBeInTheDocument();
    expect(within(completed).getByRole('button', { name: 'Ver ticket' })).toBeEnabled();
    fireEvent.click(within(completed).getByRole('button', { name: 'Ver ticket' }));
    expect(await within(completed).findByRole('heading', { name: 'Ticket V000009' })).toBeInTheDocument();
    expect(within(completed).getByRole('button', { name: 'Imprimir ticket' })).toBeEnabled();
    fireEvent.click(within(completed).getByRole('button', { name: 'Aceptar' }));
    expect(screen.queryByRole('dialog', { name: 'Pago confirmado' })).not.toBeInTheDocument();
    expect(paymentBody).toEqual({ cashSessionId: '1', orderId: '7', cashReceivedCents: '7000' });
    expect(paymentKey).toMatch(/^[0-9a-f-]{36}$/i);
  });

  test('blocks new orders after an unverifiable 201 response', async () => {
    server.use(http.post('/api/v1/cashier/orders', () => HttpResponse.json({ data: { id: '7' } }, { status: 201 })));
    renderPos();
    expect(await screen.findByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ })).toBeInTheDocument();
    await addLatteToOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Crear orden pendiente' }));
    fireEvent.change(await screen.findByLabelText('Efectivo recibido (MXN)'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y cobrar' }));

    const checkout = screen.getByRole('dialog', { name: 'Cobro en efectivo' });
    expect(await within(checkout).findByRole('button', { name: 'Reintentar cobro' })).toBeEnabled();
    expect(within(checkout).getByText(/confirma con la cafetería/)).toBeInTheDocument();
    expect(within(checkout).queryByRole('button', { name: 'Aceptar y cobrar' })).not.toBeInTheDocument();
  });

  test('shows a safe 409 message when the order can no longer accept a customer', async () => {
    server.use(
      http.patch('/api/v1/cashier/orders/7/customer', () => HttpResponse.json({ code: 'ORDER_CONFLICT' }, { status: 409 })),
    );
    renderPos();
    await acceptCustomerFromList();
    fireEvent.change(screen.getByLabelText('ID de orden pendiente'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Asociar cliente' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ya no permite asociar clientes');
  });

  test('adopts the compatible order returned by association as the POS-selected payment order', async () => {
    server.use(
      http.patch('/api/v1/cashier/orders/7/customer', () => HttpResponse.json({ data: pendingOrder })),
    );
    renderPos();
    await acceptCustomerFromList();
    fireEvent.change(screen.getByLabelText('ID de orden pendiente'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Asociar cliente' }));
    expect(await screen.findByRole('link', { name: 'Abrir cobro en pantalla completa' })).toHaveAttribute('href', '/terminal/cobro');
  });

  test('updates quantities, removes lines and shows the IVA-inclusive breakdown', async () => {
    renderPos();
    await addLatteToOrder();
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();
    expect(screen.getByText('Subtotal')).toBeInTheDocument();
    expect(screen.getByText('IVA incluido (16%)')).toBeInTheDocument();
    expect(screen.getByText('$56.03')).toBeInTheDocument();
    expect(screen.getByText('$8.97')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar cantidad de Latte' }));
    expect(await screen.findByText('2 × Latte (Mediano)')).toBeInTheDocument();
    expect(screen.getByText('$112.07')).toBeInTheDocument();
    expect(screen.getByText('$17.93')).toBeInTheDocument();
    expect(screen.getAllByText('$130.00').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Disminuir cantidad de Latte' }));
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Latte' }));
    expect(await screen.findByText('Agrega productos para preparar la orden.')).toBeInTheDocument();
  });

  test('merges identical product and options into a single line', async () => {
    renderPos();
    await addLatteToOrder();
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();

    await addLatteToOrder();

    expect(await screen.findByText('2 × Latte (Mediano)')).toBeInTheDocument();
    expect(screen.queryByText('1 × Latte (Mediano)')).not.toBeInTheDocument();
  });

  test('keeps the POS draft when the screen unmounts and remounts', async () => {
    const first = renderPos();
    await addLatteToOrder();
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();
    first.unmount();

    renderPos();
    expect(await screen.findByText('1 × Latte (Mediano)')).toBeInTheDocument();
  });

  test('offers scan and token QR actions and loads an order from a token', async () => {
    let scanBody: unknown;
    server.use(http.post('/api/v1/cashier/orders/scan-cash-qr', async ({ request }) => {
      scanBody = await request.json();
      return HttpResponse.json({
        data: {
          orderId: '7',
          orderFolio: 'A000007',
          totalCents: '6500',
          paymentExpiresAt: '2099-01-01T12:30:00.000Z',
          items: [{ productName: 'Latte', quantity: 1, options: [{ optionName: 'Grande' }] }],
        },
      });
    }));

    renderPos();
    expect(await screen.findByRole('heading', { name: 'Cobrar pedido con QR' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escanear QR' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar token' }));
    fireEvent.change(screen.getByLabelText('Código QR o token'), {
      target: { value: `cafeteria:cash:${'A'.repeat(43)}` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cargar pedido' }));

    expect(await screen.findByRole('heading', { name: 'Pedido cargado por QR' })).toBeInTheDocument();
    expect(screen.getByText('1 × Latte (Grande)')).toBeInTheDocument();
    expect(scanBody).toEqual({ token: 'A'.repeat(43) });
  });
});
