import { render, screen } from '@testing-library/react';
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
  test('el catálogo inicial no consulta ranking ni sin movimiento y oculta la barra de subsecciones', async () => {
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
    expect(screen.queryByRole('navigation', { name: 'Secciones de productos' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Método de pago')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([]);
  });

  test('cualquier vista de reporte o desconocida vuelve al catálogo sin mostrar analítica', async () => {
    renderProducts('/terminal/administracion/catalogo?vista=ranking');
    expect(await screen.findByText('Catálogo inyectado')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ranking de productos' })).not.toBeInTheDocument();
  });
});
