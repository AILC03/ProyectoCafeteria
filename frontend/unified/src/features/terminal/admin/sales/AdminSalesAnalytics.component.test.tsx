import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { salesSeriesForUrl } from '../../../../test/seriesFixture';
import { AdminSalesAnalytics, seriesBucketLabel } from './AdminSalesAnalytics';

const TODAY = { from: '2026-11-24T08:00:00.000Z', to: '2026-11-25T08:00:00.000Z' };
const LONG = { from: '2026-09-01T07:00:00.000Z', to: '2026-11-24T08:00:00.000Z' };

beforeEach(() => setCsrfToken('admin-series-test'));
afterEach(() => invalidateCsrfToken());

function mockSeries(values: (index: number) => Partial<Record<'totalCents' | 'ticketCount' | 'unitsSold', string>> = () => ({})) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get('/api/v1/admin/dashboard/sales-series', ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({ data: salesSeriesForUrl(request.url, values as never) });
    }),
  );
  return queries;
}

describe('AdminSalesAnalytics', () => {
  test('dibuja la serie del periodo con etiqueta local y datos exactos plegados', async () => {
    const queries = mockSeries((index) =>
      index === 0
        ? { totalCents: '4800', ticketCount: '2', unitsSold: '3' }
        : index === 1
          ? { totalCents: '1200', ticketCount: '1', unitsSold: '2' }
          : {},
    );
    render(<AdminSalesAnalytics {...TODAY} method="ALL" />);

    const figure = await screen.findByRole('figure');
    expect(within(figure).getByText('Serie de ventas del periodo')).toBeInTheDocument();
    expect(figure.querySelector('.admin-chart-line-path')).not.toBeNull();
    expect(queries[0]!.get('granularity')).toBe('hour');
    expect(queries[0]!.has('method')).toBe(false);
    expect(screen.getByText('Intervalos')).toBeInTheDocument();
    expect(screen.getByText('$48.00')).toBeInTheDocument();

    const details = within(figure).getByText('Ver datos').closest('details')!;
    const table = within(details).getByRole('table', {
      name: /Serie de ventas del periodo — datos exactos/,
    });
    expect(within(table).getAllByRole('rowheader')).toHaveLength(24);
  });

  test('la métrica cambia la unidad y el eje sin consultar de nuevo', async () => {
    const queries = mockSeries((index) =>
      index === 0 ? { totalCents: '4800', ticketCount: '2', unitsSold: '3' } : {},
    );
    render(<AdminSalesAnalytics {...TODAY} method="CASH" />);
    const figure = await screen.findByRole('figure');
    expect(queries).toHaveLength(1);
    expect(queries[0]!.get('method')).toBe('CASH');

    fireEvent.change(screen.getByLabelText('Métrica'), { target: { value: 'tickets' } });
    await waitFor(() =>
      expect(
        within(figure).getByRole('img', { name: /24 intervalos; máximo 2; unidad Tickets/ }),
      ).toBeInTheDocument(),
    );
    expect(queries).toHaveLength(1);
  });

  test('un rango mayor a 31 días deshabilita Hora y consulta series diarias', async () => {
    const queries = mockSeries();
    render(<AdminSalesAnalytics {...LONG} method="ALL" />);
    await screen.findByRole('figure');

    const hour = screen.getByRole('button', { name: 'Hora' });
    expect(hour).toBeDisabled();
    expect(hour).toHaveAttribute('aria-pressed', 'false');
    expect(queries[0]!.get('granularity')).toBe('day');
    expect(screen.getByText(/Hora no está disponible/)).toBeInTheDocument();
  });

  test('cambiar granularidad consulta una sola vez por combinación', async () => {
    const queries = mockSeries();
    render(<AdminSalesAnalytics {...TODAY} method="ALL" />);
    await screen.findByRole('figure');
    fireEvent.click(screen.getByRole('button', { name: 'Día' }));

    await waitFor(() => expect(queries.at(-1)!.get('granularity')).toBe('day'));
    expect(queries).toHaveLength(2);
  });

  test('un fallo de la serie se muestra como error recuperable, no como cero', async () => {
    server.use(
      http.get('/api/v1/admin/dashboard/sales-series', () =>
        HttpResponse.json({ code: 'DEPENDENCY_UNAVAILABLE' }, { status: 503 }),
      ),
    );
    render(<AdminSalesAnalytics {...TODAY} method="ALL" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /series no están disponibles|No fue posible|no se puede verificar/i,
    );
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar serie' })).toBeInTheDocument();
  });

  test('etiqueta de hora conserva el offset para distinguir horas repetidas', () => {
    expect(seriesBucketLabel('2026-11-01T01:00:00-07:00', 'hour')).toContain('-07:00');
    expect(seriesBucketLabel('2026-11-01T01:00:00-08:00', 'hour')).toContain('-08:00');
    expect(seriesBucketLabel('2026-11-01T00:00:00-07:00', 'day')).not.toContain('-07:00');
  });
});
