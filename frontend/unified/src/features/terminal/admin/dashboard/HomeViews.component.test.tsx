import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import { salesSeriesForUrl } from '../../../../test/seriesFixture';
import { productRankingForUrl } from '../../../../test/rankingFixture';
import { categoryParticipationForUrl } from '../../../../test/categoryFixture';
import { DashboardSummary } from './DashboardSummary';

const now = () => new Date('2026-11-24T20:00:00.000Z');

function summaryFor(url: string) {
  const q = new URL(url).searchParams;
  const from = q.get('from')!;
  const to = q.get('to')!;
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

const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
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
  );
});

function renderHome(path = '/terminal/administracion') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DashboardSummary now={now} />
    </MemoryRouter>,
  );
}

describe('Inicio — vistas gráficas', () => {
  test('Resumen conserva el bloque y la navegación de secciones', async () => {
    renderHome();
    expect(await screen.findByText('Ventas registradas')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de Inicio' });
    expect(within(nav).getByRole('link', { name: 'Resumen' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Comportamiento de ventas')).toBeInTheDocument();
  });

  test('Ventas muestra evolución, actividad y comparación desde una sola serie', async () => {
    renderHome('/terminal/administracion?vista=ventas');
    expect(await screen.findByText('Evolución de ventas')).toBeInTheDocument();
    expect(await screen.findByText('Actividad por intervalo')).toBeInTheDocument();
    expect(await screen.findByText('Comparación del periodo')).toBeInTheDocument();
    expect(calls.filter((call) => call === 'series')).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('Métrica'), { target: { value: 'tickets' } });
    await waitFor(() => expect(calls.filter((call) => call === 'series')).toHaveLength(1));
  });

  test('Productos consulta solo top y bottom, no el catálogo', async () => {
    renderHome('/terminal/administracion?vista=productos');
    expect(await screen.findByText('Más vendidos')).toBeInTheDocument();
    expect(await screen.findByText('Menos vendidos con movimiento')).toBeInTheDocument();
    expect(calls.filter((call) => call === 'ranking')).toHaveLength(2);
    expect(calls).not.toContain('categories');
  });

  test('Categorías comparte una consulta entre dona y barras', async () => {
    renderHome('/terminal/administracion?vista=categorias');
    expect(await screen.findByText('Distribución por categoría')).toBeInTheDocument();
    expect(await screen.findByText('Comparación de categorías')).toBeInTheDocument();
    expect(calls.filter((call) => call === 'categories')).toHaveLength(1);
  });

  test('una vista desconocida vuelve a Resumen', async () => {
    renderHome('/terminal/administracion?vista=otra');
    expect(await screen.findByText('Comportamiento de ventas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resumen' })).toHaveAttribute('aria-current', 'page');
  });

  test('los enlaces de detalle llevan métrica, top y dirección', async () => {
    renderHome('/terminal/administracion?vista=productos');
    await screen.findByText('Más vendidos');

    fireEvent.change(screen.getByLabelText('Métrica'), { target: { value: 'amount' } });
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '10' } });

    const top = new URL(
      screen.getByRole('link', { name: 'Ver ranking de más vendidos' }).getAttribute('href')!,
      'http://local',
    );
    expect(top.pathname).toBe('/terminal/administracion/catalogo');
    expect(top.searchParams.get('vista')).toBe('ranking');
    expect(top.searchParams.get('metric')).toBe('amount');
    expect(top.searchParams.get('top')).toBe('10');
    expect(top.searchParams.get('direction')).toBe('top');

    const bottom = new URL(
      screen.getByRole('link', { name: 'Ver ranking de menos vendidos' }).getAttribute('href')!,
      'http://local',
    );
    expect(bottom.searchParams.get('metric')).toBe('amount');
    expect(bottom.searchParams.get('top')).toBe('10');
    expect(bottom.searchParams.get('direction')).toBe('bottom');
  });

  test('Ventas y Categorías enlazan al módulo con su métrica', async () => {
    const ventas = renderHome('/terminal/administracion?vista=ventas');
    await screen.findByText('Evolución de ventas');
    fireEvent.change(screen.getByLabelText('Métrica'), { target: { value: 'tickets' } });
    const analitica = new URL(
      screen
        .getByRole('link', { name: 'Ver analítica completa de ventas' })
        .getAttribute('href')!,
      'http://local',
    );
    expect(analitica.pathname).toBe('/terminal/administracion/ventas');
    expect(analitica.searchParams.get('vista')).toBe('analitica');
    expect(analitica.searchParams.get('metric')).toBe('tickets');
    ventas.unmount();

    renderHome('/terminal/administracion?vista=categorias');
    await screen.findByText('Distribución por categoría');
    fireEvent.change(screen.getByLabelText('Métrica'), { target: { value: 'amount' } });
    const participacion = new URL(
      screen.getByRole('link', { name: 'Ver participación completa' }).getAttribute('href')!,
      'http://local',
    );
    expect(participacion.pathname).toBe('/terminal/administracion/categorias');
    expect(participacion.searchParams.get('vista')).toBe('participacion');
    expect(participacion.searchParams.get('metric')).toBe('amount');
  });

  test('Resumen distingue hora repetida y cobertura parcial en la etiqueta', async () => {
    renderHome(
      '/terminal/administracion?from=2026-11-01T07:30:00.000Z&to=2026-11-01T09:30:00.000Z',
    );
    await screen.findByText('Comportamiento de ventas');

    const details = screen.getAllByText('Ver datos')[0]!.closest('details')!;
    const table = details.querySelector('table')!;
    expect(table.textContent).toContain('UTC-07:00');
    expect(table.textContent).toContain('UTC-08:00');
    expect(table.textContent).toContain('Parcial');
    expect(table.textContent).toContain('Hora repetida');
  });
});
