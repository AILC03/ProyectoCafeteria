import { fireEvent, render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test } from 'vitest';
import { SessionProvider } from '../../../../shared/auth/SessionProvider';
import { server } from '../../../../test/server';
import { ReportesPage } from './ReportesPage';

const workspaceFixture = {
  categories: [
    { id: '1', name: 'Bebidas Calientes', isActive: true, createdAt: '2026-11-01T10:00:00Z', productCount: '2' },
  ],
  products: [
    { id: '10', name: 'Latte Vainilla', categoryId: '1', categoryName: 'Bebidas Calientes', basePriceCents: '6500', isAvailable: true, createdAt: '2026-11-01T10:00:00Z' },
  ],
  customers: [
    { id: '20', name: 'María González', customerNumber: 'CLI-020', phone: '6641234567', isActive: true, createdAt: '2026-11-02T10:00:00Z' },
  ],
  staff: [
    { id: '2', name: 'Ana López', username: 'ana', role: 'CAJERO', isActive: true, createdAt: '2026-10-01T10:00:00Z' },
  ],
  cashSessions: [
    { id: '5', employeeName: 'Ana López', closedByName: 'Ana López', openedAt: '2026-11-24T15:00:00Z', closedAt: '2026-11-24T23:00:00Z', openingAmountCents: '100000', expectedCashCents: '250000', countedCashCents: '250000', differenceCents: '0', exceptionalCloseReason: null },
  ],
  orders: [
    { id: '50', folio: 'ORD-050', status: 'LISTO', source: 'CASHIER', paymentMethod: 'CASH', totalCents: '13000', customerId: '20', customerName: 'María González', staffId: '2', staffName: 'Ana López', createdAt: '2026-11-24T16:00:00Z', prepSeconds: '120' },
  ],
  sales: [
    {
      id: '100',
      saleNumber: 'VTA-0100',
      orderId: '50',
      folio: 'ORD-050',
      soldAt: '2026-11-24T16:05:00Z',
      method: 'CASH',
      source: 'CASHIER',
      orderStatus: 'LISTO',
      totalCents: '13000',
      unitsSold: '2',
      customerId: '20',
      customerName: 'María González',
      cashierId: '2',
      cashierName: 'Ana López',
      ticketItems: '2 × Latte Vainilla',
      items: [{ productId: '10', categoryId: '1', quantity: 2, lineTotalCents: '13000' }],
    },
  ],
};

beforeEach(() => {
  server.use(
    http.get('/api/v1/auth/me', () =>
      HttpResponse.json({
        data: { id: '1', name: 'Admin Demo', role: 'ADMINISTRADOR', accountType: 'STAFF', mustChangePin: false },
      }),
    ),
    http.get('/api/v1/admin/reports/workspace', () =>
      HttpResponse.json({ data: workspaceFixture }),
    ),
  );
});

describe('ReportesPage — pantalla única de reportes', () => {
  test('permite cambiar entre tipos de reporte, abrir filtros avanzados y exportar PDF/Excel', async () => {
    render(
      <MemoryRouter>
        <SessionProvider>
          <ReportesPage />
        </SessionProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('VTA-0100')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Descargar PDF/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Descargar Excel/ })).toBeEnabled();

    // Abrir filtros avanzados
    fireEvent.click(screen.getByRole('button', { name: /Filtros avanzados/ }));
    expect(screen.getByText('Filtros avanzados de Ventas')).toBeInTheDocument();

    // Cambiar tipo de reporte a Clientes
    fireEvent.change(screen.getByLabelText('Tipo de reporte'), { target: { value: 'clientes' } });
    expect((await screen.findAllByText('María González')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Detalle de Clientes')).toBeInTheDocument();

    // Cambiar tipo de reporte a Cortes de Caja
    fireEvent.change(screen.getByLabelText('Tipo de reporte'), { target: { value: 'caja' } });
    expect(await screen.findByText('Detalle de Cortes de Caja')).toBeInTheDocument();
  });
});
