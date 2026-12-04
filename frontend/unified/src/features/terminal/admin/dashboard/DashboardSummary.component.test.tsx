import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import { categoryParticipationForUrl } from '../../../../test/categoryFixture';
import { productRankingForUrl } from '../../../../test/rankingFixture';
import { salesSeriesForUrl } from '../../../../test/seriesFixture';
import { DashboardSummary } from './DashboardSummary';

const now = () => new Date('2026-11-24T20:00:00.000Z');

function summaryFor(url: string) {
  const query = new URL(url).searchParams;
  const from = query.get('from')!;
  const to = query.get('to')!;
  const duration = Date.parse(to) - Date.parse(from);
  return {
    generatedAt: '2026-11-24T18:30:00.000Z',
    currency: 'MXN',
    period: {
      from,
      to,
      timeZone: 'America/Tijuana',
      previousFrom: new Date(Date.parse(from) - duration).toISOString(),
      previousTo: from,
    },
    totalCents: '88500',
    ticketCount: '11',
    averageTicketCents: '8045',
    unitsSold: '19',
    paymentMix: { cashCents: '83000', stripeCents: '5500' },
    comparison: {
      totalCents: { previous: '60000', change: '28500', changePercent: '47.50' },
      ticketCount: { previous: '8', change: '3', changePercent: '37.50' },
      averageTicketCents: { previous: '7500', change: '545', changePercent: '7.27' },
      unitsSold: { previous: '12', change: '7', changePercent: '58.33' },
    },
  };
}

let calls: string[] = [];

beforeEach(() => {
  calls = [];
  server.use(
    http.get('/api/v1/admin/dashboard/summary', ({ request }) => {
      calls.push('summary');
      return HttpResponse.json({ data: summaryFor(request.url) });
    }),
    http.get('/api/v1/admin/dashboard/sales-series', ({ request }) => {
      calls.push('series');
      return HttpResponse.json({ data: salesSeriesForUrl(request.url) });
    }),
    http.get('/api/v1/admin/dashboard/product-ranking', ({ request }) => {
      calls.push('ranking');
      return HttpResponse.json({ data: productRankingForUrl(request.url) });
    }),
    http.get('/api/v1/admin/dashboard/category-participation', ({ request }) => {
      calls.push('categories');
      return HttpResponse.json({ data: categoryParticipationForUrl(request.url) });
    }),
    http.get('/api/v1/cash-sessions/current', () => {
      calls.push('cash');
      return HttpResponse.json({ data: null });
    }),
    http.get('/api/v1/sales', () => {
      calls.push('sales');
      return HttpResponse.json({ data: [], page: { limit: 5, nextCursor: null } });
    }),
    http.get('/api/v1/admin/dashboard/no-movement-products', () => {
      calls.push('no-movement');
      return HttpResponse.json({ data: {} });
    }),
  );
});

function renderHome() {
  return render(
    <MemoryRouter>
      <DashboardSummary now={now} />
    </MemoryRouter>,
  );
}

describe('Inicio — resumen y gráficas ejecutivas', () => {
  test('conserva el resumen y muestra cuatro gráficas sin tablas operativas', async () => {
    renderHome();

    expect(await screen.findByText('Ventas registradas')).toBeInTheDocument();
    expect(screen.getAllByText('$885.00').length).toBeGreaterThan(0);
    expect(screen.getByText(/\+47\.50 %/)).toBeInTheDocument();
    expect(screen.getByText('Mezcla por importe')).toBeInTheDocument();
    expect(await screen.findByText('Comportamiento de ventas')).toBeInTheDocument();
    expect(await screen.findByText('Métodos de pago')).toBeInTheDocument();
    expect(await screen.findByText('Productos más vendidos')).toBeInTheDocument();
    expect(await screen.findByText('Participación por categorías')).toBeInTheDocument();

    // Las tablas operativas de DA-001 ya no viven en Inicio.
    expect(screen.queryByRole('heading', { name: 'Caja actual' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Últimas ventas' })).not.toBeInTheDocument();
    expect(screen.queryByText('Activos sin movimiento')).not.toBeInTheDocument();
    expect(calls).not.toContain('cash');
    expect(calls).not.toContain('sales');
    expect(calls).not.toContain('no-movement');
    expect(calls.filter((call) => call === 'summary')).toHaveLength(1);
  });

  test('los enlaces llevan el periodo y método a cada módulo', async () => {
    renderHome();
    await screen.findByText('Productos más vendidos');

    const ventas = new URL(
      screen.getByRole('link', { name: 'Ver analítica de ventas' }).getAttribute('href')!,
      'http://local',
    );
    expect(ventas.pathname).toBe('/terminal/administracion/ventas');
    expect(ventas.searchParams.get('vista')).toBe('analitica');
    expect(ventas.searchParams.get('from')).toBe('2026-11-24T08:00:00.000Z');
    expect(ventas.searchParams.get('to')).toBe('2026-11-25T08:00:00.000Z');
    expect(ventas.searchParams.get('metric')).toBe('amount');

    const ranking = new URL(
      screen.getByRole('link', { name: 'Ver ranking completo' }).getAttribute('href')!,
      'http://local',
    );
    expect(ranking.pathname).toBe('/terminal/administracion/catalogo');
    expect(ranking.searchParams.get('vista')).toBe('ranking');
    expect(ranking.searchParams.get('from')).toBeTruthy();
    expect(ranking.searchParams.get('metric')).toBe('units');
    expect(ranking.searchParams.get('direction')).toBe('top');
    expect(ranking.searchParams.get('top')).toBe('5');

    const categorias = new URL(
      screen.getByRole('link', { name: 'Ver participación completa' }).getAttribute('href')!,
      'http://local',
    );
    expect(categorias.pathname).toBe('/terminal/administracion/categorias');
    expect(categorias.searchParams.get('vista')).toBe('participacion');
    expect(categorias.searchParams.get('from')).toBeTruthy();
    expect(categorias.searchParams.get('metric')).toBe('amount');
  });

  test('cambiar el método actualiza resumen y gráficas una sola vez', async () => {
    renderHome();
    await screen.findByText('Productos más vendidos');
    calls = [];

    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: 'CASH' } });
    await waitFor(() => expect(calls).toContain('summary'));
    await waitFor(() => expect(calls).toContain('series'));
    expect(calls.filter((call) => call === 'summary')).toHaveLength(1);
    expect(calls).not.toContain('cash');
    expect(calls).not.toContain('sales');
  });

  test('un fallo de categorías no oculta resumen ni otras gráficas', async () => {
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', () =>
        HttpResponse.json({ code: 'DEPENDENCY_UNAVAILABLE' }, { status: 503 }),
      ),
    );
    renderHome();

    expect(await screen.findByText('Ventas registradas')).toBeInTheDocument();
    expect(await screen.findByText('Comportamiento de ventas')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(/participación no está disponible/i);
    expect(screen.getByRole('button', { name: 'Reintentar categorías' })).toBeInTheDocument();
    expect(screen.getByText('Productos más vendidos')).toBeInTheDocument();
  });

  test('sin resumen las gráficas de recursos no inventan montos', async () => {
    server.use(
      http.get('/api/v1/admin/dashboard/summary', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR' }, { status: 500 }),
      ),
    );
    renderHome();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Métodos de pago')).not.toBeInTheDocument();
    expect(await screen.findByText('Comportamiento de ventas')).toBeInTheDocument();
    expect(screen.getAllByText('Ver datos').length).toBeGreaterThan(0);
  });
});
