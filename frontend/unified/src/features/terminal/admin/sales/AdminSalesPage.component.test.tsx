import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { salesSeriesForUrl } from '../../../../test/seriesFixture';
import { AdminSalesPage } from './AdminSalesPage';

const fixedNow = () => new Date('2026-11-24T20:00:00.000Z');

const sale = {
  id: '9',
  saleNumber: 'V000009',
  orderId: '8',
  paymentId: '7',
  totalCents: '4500',
  soldAt: '2026-11-24T18:00:00.000Z',
  method: 'CASH',
};

function renderSales() {
  return render(
    <MemoryRouter>
      <AdminSalesPage now={fixedNow} />
    </MemoryRouter>,
  );
}

beforeEach(() => setCsrfToken('admin-sales-test'));
afterEach(() => invalidateCsrfToken());

describe('Administración → Ventas', () => {
  test('consulta el historial más reciente primero con límites de Tijuana', async () => {
    const queries: URLSearchParams[] = [];
    const summaryCalls: string[] = [];
    server.use(
      http.get('/api/v1/sales', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: [sale], page: { limit: 20, nextCursor: null } });
      }),
      http.get('/api/v1/sales/summary', () => {
        summaryCalls.push('summary');
        return HttpResponse.json({ data: {} });
      }),
    );
    renderSales();

    expect(await screen.findByText('V000009')).toBeInTheDocument();
    expect(screen.getByText('#8')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Efectivo')).toBeInTheDocument();
    expect(screen.getByText('$45.00')).toBeInTheDocument();
    expect(queries[0]!.get('from')).toBe('2026-11-24T08:00:00.000Z');
    expect(queries[0]!.get('to')).toBe('2026-11-25T08:00:00.000Z');
    expect(queries[0]!.get('order')).toBe('desc');
    expect(queries[0]!.get('limit')).toBe('20');
    expect(queries[0]!.has('method')).toBe(false);
    // El resumen operativo no se usa en Ventas administrativas.
    expect(summaryCalls).toEqual([]);
  });

  test('pagina con el cursor opaco y reinicia al cambiar de periodo', async () => {
    const cursors: Array<string | null> = [];
    server.use(
      http.get('/api/v1/sales', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        cursors.push(cursor);
        return HttpResponse.json({
          data: [sale],
          page: { limit: 20, nextCursor: cursor === null ? 'cursor-2' : null },
        });
      }),
    );
    renderSales();
    await screen.findByText('V000009');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(cursors).toEqual([null, 'cursor-2']));
    expect(screen.getByText('Página 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 7 días' }));
    await waitFor(() => expect(cursors.at(-1)).toBeNull());
    expect(screen.getByText('Página 1')).toBeInTheDocument();
  });

  test('muestra estado vacío verificable sin inventar ventas', async () => {
    server.use(
      http.get('/api/v1/sales', () =>
        HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } }),
      ),
    );
    renderSales();
    expect(
      await screen.findByText('No hay ventas en el periodo seleccionado.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('abre el ticket sin emitir accesos nuevos y devuelve el foco al cerrar', async () => {
    const requests: string[] = [];
    server.use(
      http.get('/api/v1/sales', () =>
        HttpResponse.json({ data: [sale], page: { limit: 20, nextCursor: null } }),
      ),
      http.get('/api/v1/sales/:id/ticket', ({ request }) => {
        requests.push(`${request.method} ${new URL(request.url).pathname}`);
        return HttpResponse.json({
          data: {
            saleId: '9',
            saleNumber: 'V000009',
            orderFolio: 'A000008',
            soldAt: '2026-11-24T18:00:00.000Z',
            currency: 'MXN',
            totalCents: '4500',
            cashReceivedCents: '5000',
            changeCents: '500',
            items: [
              {
                productName: 'Americano Clásico',
                quantity: 1,
                unitPriceCents: '4500',
                lineTotalCents: '4500',
              },
            ],
            registration: null,
          },
        });
      }),
    );
    renderSales();
    const button = await screen.findByRole('button', { name: 'Ver ticket V000009' });
    fireEvent.click(button);

    expect(await screen.findByRole('heading', { name: 'Ticket reimpreso' })).toHaveFocus();
    expect(requests).toEqual(['GET /api/v1/sales/9/ticket']);

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar ticket' }));
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('un error de red no se presenta como periodo sin ventas', async () => {
    server.use(
      http.get('/api/v1/sales', () =>
        new HttpResponse(JSON.stringify({ code: 'INTERNAL_ERROR' }), {
          status: 500,
          headers: { 'content-type': 'application/problem+json' },
        }),
      ),
    );
    renderSales();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /no se puede verificar|No fue posible consultar/i,
    );
    expect(screen.queryByText('No hay ventas en el periodo seleccionado.')).not.toBeInTheDocument();
  });

  test('mantiene la exportación y el aviso de alcance completo', async () => {
    server.use(
      http.get('/api/v1/sales', () =>
        HttpResponse.json({ data: [sale], page: { limit: 20, nextCursor: null } }),
      ),
    );
    renderSales();
    await screen.findByText('V000009');
    const button = screen.getByRole('button', { name: 'Descargar ventas (CSV)' });
    const pdfButton = screen.getByRole('button', { name: 'Descargar ventas (PDF)' });
    expect(button).toBeInTheDocument();
    expect(pdfButton).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reporte de ventas (CSV)' }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: /Ventas/ })).getByText(
        /todas las ventas filtradas, no solo la página visible/,
      ),
    ).toBeInTheDocument();
  });

  test('la sección Analítica se monta desde la URL y no consulta el historial', async () => {
    const salesCalls: string[] = [];
    const seriesCalls: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/sales', () => {
        salesCalls.push('sales');
        return HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } });
      }),
      http.get('/api/v1/admin/dashboard/sales-series', ({ request }) => {
        seriesCalls.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: salesSeriesForUrl(request.url) });
      }),
    );
    render(
      <MemoryRouter initialEntries={['/terminal/administracion/ventas?vista=analitica']}>
        <AdminSalesPage now={fixedNow} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Serie de ventas' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de ventas' });
    expect(within(nav).getByRole('link', { name: 'Analítica' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(seriesCalls.length).toBeGreaterThan(0);
    expect(salesCalls).toEqual([]);
  });

  test('Analítica hidrata métrica y granularidad desde la URL', async () => {
    const seriesCalls: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/sales-series', ({ request }) => {
        seriesCalls.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: salesSeriesForUrl(request.url) });
      }),
    );
    render(
      <MemoryRouter
        initialEntries={[
          '/terminal/administracion/ventas?vista=analitica&metric=tickets&granularity=day',
        ]}
      >
        <AdminSalesPage now={fixedNow} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Serie de ventas' })).toBeInTheDocument();
    expect(screen.getByLabelText('Métrica')).toHaveValue('tickets');
    expect(screen.getByRole('button', { name: 'Día' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() => expect(seriesCalls.at(-1)!.get('granularity')).toBe('day'));
    expect(seriesCalls.every((query) => query.get('granularity') === 'day')).toBe(true);
  });

  test('una sección desconocida vuelve al Historial sin mostrar Analítica', async () => {
    server.use(
      http.get('/api/v1/sales', () =>
        HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } }),
      ),
    );
    render(
      <MemoryRouter initialEntries={['/terminal/administracion/ventas?vista=otra']}>
        <AdminSalesPage now={fixedNow} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText('No hay ventas en el periodo seleccionado.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Serie de ventas' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Historial' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
