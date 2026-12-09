import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import { ReportCustomersPage } from './ReportCustomersPage';

const customersFixture = {
  period: { from: '2026-11-24T08:00:00.000Z', to: '2026-11-25T08:00:00.000Z' },
  generatedAt: '2026-11-24T20:00:00.000Z',
  filters: { customerType: null, source: null, method: null, search: null },
  summary: {
    totalRegisteredCustomers: '120',
    newCustomersInPeriod: '8',
    activeCustomersInPeriod: '24',
    repeatCustomersInPeriod: '10',
    registeredOrdersCount: '38',
    registeredTotalCents: '420000',
    guestOrdersCount: '12',
    guestTotalCents: '95000',
    averageCustomerSpendCents: '17500',
    repeatRatePercent: '41.67',
  },
  ranking: [
    {
      customerId: '15',
      customerNumber: 'CLI-0015',
      customerName: 'María González',
      customerType: 'registered',
      ordersCount: '4',
      unitsSold: '9',
      totalCents: '64000',
      lastOrderAt: '2026-11-24T19:00:00Z',
      preferredMethod: 'Tarjeta',
    },
  ],
  dailyActivity: [
    { day: '2026-11-24', newRegistrations: '8', activeCustomers: '24', totalCents: '515000' },
  ],
};

let lastCustomersUrl = '';

beforeEach(() => {
  lastCustomersUrl = '';
  server.use(
    http.get('/api/v1/admin/reports/customers', ({ request }) => {
      lastCustomersUrl = request.url;
      return HttpResponse.json({ data: customersFixture });
    }),
  );
});

describe('Reporte de Clientes', () => {
  test('muestra KPIs, filtros de clientes, gráficas y botones PDF/Excel', async () => {
    render(<ReportCustomersPage now={() => new Date('2026-11-24T20:00:00.000Z')} />);

    expect(await screen.findByRole('heading', { name: 'Reporte de Clientes' })).toBeInTheDocument();
    expect(await screen.findByText('María González')).toBeInTheDocument();
    expect(screen.getByText('41.67%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Descargar PDF/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Descargar Excel/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tipo de cliente'), {
      target: { value: 'registered' },
    });
    await waitFor(() => {
      expect(lastCustomersUrl).toContain('customerType=registered');
    });
  });
});
