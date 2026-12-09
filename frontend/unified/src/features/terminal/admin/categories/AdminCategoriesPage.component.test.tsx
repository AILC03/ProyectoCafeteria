import { render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import { categoryParticipationForUrl } from '../../../../test/categoryFixture';
import { AdminCategoriesPage } from './AdminCategoriesPage';

const fixedNow = () => new Date('2026-11-24T20:00:00.000Z');

function renderCategories(path = '/terminal/administracion/categorias') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminCategoriesPage now={fixedNow} catalog={<p>Catálogo de categorías</p>} />
    </MemoryRouter>,
  );
}

describe('Administración → Categorías', () => {
  test('el catálogo inicial no consulta participación y oculta la barra de subsecciones', async () => {
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', () => {
        calls.push('participation');
        return HttpResponse.json({ data: categoryParticipationForUrl('') });
      }),
    );
    renderCategories();

    expect(screen.getByText('Catálogo de categorías')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Secciones de categorías' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Método de pago')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([]);
  });

  test('cualquier vista de reporte o desconocida vuelve al catálogo', async () => {
    renderCategories('/terminal/administracion/categorias?vista=participacion');
    expect(await screen.findByText('Catálogo de categorías')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Participación por categorías' }),
    ).not.toBeInTheDocument();
  });
});
