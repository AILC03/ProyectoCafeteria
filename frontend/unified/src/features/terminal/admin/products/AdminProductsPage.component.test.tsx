import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import { noMovementForUrl } from '../../../../test/noMovementFixture';
import { productRankingForUrl } from '../../../../test/rankingFixture';
import { AdminProductsPage } from './AdminProductsPage';

const fixedNow = () => new Date('2026-11-24T20:00:00.000Z');

function renderProducts(path = '/terminal/administracion/catalogo') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminProductsPage now={fixedNow} catalog={<p>Catálogo inyectado</p>} />
    </MemoryRouter>,
  );
}

describe('Administración → Productos', () => {
  test('el catálogo inicial no consulta ranking ni sin movimiento', async () => {
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/product-ranking', () => {
        calls.push('ranking');
        return HttpResponse.json({ data: productRankingForUrl('') });
      }),
      http.get('/api/v1/admin/dashboard/no-movement-products', () => {
        calls.push('no-movement');
        return HttpResponse.json({ data: noMovementForUrl('', []) });
      }),
    );
    renderProducts();

    expect(screen.getByText('Catálogo inyectado')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de productos' });
    expect(within(nav).getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByLabelText('Método de pago')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([]);
  });

  test('Ranking consulta solo su recurso con límites de Tijuana', async () => {
    const queries: URLSearchParams[] = [];
    const productsCalls: string[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/product-ranking', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: productRankingForUrl(request.url) });
      }),
      http.get('/api/v1/admin/products', () => {
        productsCalls.push('products');
        return HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } });
      }),
    );
    renderProducts('/terminal/administracion/catalogo?vista=ranking');

    expect(
      await screen.findByRole('heading', { name: 'Ranking de productos' }),
    ).toBeInTheDocument();
    expect(queries[0]!.get('from')).toBe('2026-11-24T08:00:00.000Z');
    expect(queries[0]!.get('to')).toBe('2026-11-25T08:00:00.000Z');
    expect(screen.getByLabelText('Método de pago')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descargar ranking (CSV)' })).toBeInTheDocument();
    expect(productsCalls).toEqual([]);
    expect(screen.queryByText('Catálogo inyectado')).not.toBeInTheDocument();
  });

  test('Ranking hidrata métrica, dirección y top desde la URL', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/product-ranking', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: productRankingForUrl(request.url) });
      }),
    );
    renderProducts(
      '/terminal/administracion/catalogo?vista=ranking&metric=amount&direction=bottom&top=10',
    );

    await screen.findByRole('heading', { name: 'Ranking de productos' });
    await waitFor(() => {
      expect(queries[0]!.get('metric')).toBe('amount');
      expect(queries[0]!.get('direction')).toBe('bottom');
      expect(queries[0]!.get('top')).toBe('10');
    });
    expect(screen.getByLabelText('Métrica del ranking')).toHaveValue('amount');
    expect(screen.getByLabelText('Dirección del ranking')).toHaveValue('bottom');
    expect(screen.getByLabelText('Cantidad de productos')).toHaveValue('10');
  });

  test('Sin movimiento consulta su lista y conserva el aviso de universo', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/no-movement-products', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: noMovementForUrl(request.url, []) });
      }),
    );
    renderProducts('/terminal/administracion/catalogo?vista=sin-movimiento');

    expect(
      await screen.findByRole('heading', { name: 'Activos sin movimiento' }),
    ).toBeInTheDocument();
    expect(queries.length).toBeGreaterThan(0);
    expect(await screen.findByText(/No hay productos sin movimiento/i)).toBeInTheDocument();
    expect(screen.queryByText('Catálogo inyectado')).not.toBeInTheDocument();
  });

  test('una sección desconocida vuelve al catálogo sin mostrar analítica', async () => {
    renderProducts('/terminal/administracion/catalogo?vista=otra');
    expect(await screen.findByText('Catálogo inyectado')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ranking de productos' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('el método elegido en Ranking se envía a la consulta', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/product-ranking', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: productRankingForUrl(request.url) });
      }),
    );
    renderProducts('/terminal/administracion/catalogo?vista=ranking');
    await screen.findByRole('heading', { name: 'Ranking de productos' });
    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: 'CASH' } });
    await waitFor(() => expect(queries.at(-1)!.get('method')).toBe('CASH'));
  });
});
