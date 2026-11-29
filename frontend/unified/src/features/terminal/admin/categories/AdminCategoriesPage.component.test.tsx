import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  test('el catálogo inicial no consulta participación', async () => {
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', () => {
        calls.push('participation');
        return HttpResponse.json({ data: categoryParticipationForUrl('') });
      }),
    );
    renderCategories();

    expect(screen.getByText('Catálogo de categorías')).toBeInTheDocument();
    expect(screen.queryByLabelText('Método de pago')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([]);
  });

  test('Participación consulta una vez por métrica y muestra advertencia y CSV', async () => {
    const queries: URLSearchParams[] = [];
    const categoriesCalls: string[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: categoryParticipationForUrl(request.url) });
      }),
      http.get('/api/v1/admin/categories', () => {
        categoriesCalls.push('categories');
        return HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } });
      }),
    );
    renderCategories('/terminal/administracion/categorias?vista=participacion');

    expect(
      await screen.findByRole('heading', { name: 'Participación por categorías' }),
    ).toBeInTheDocument();
    expect(queries[0]!.get('from')).toBe('2026-11-24T08:00:00.000Z');
    expect(queries[0]!.get('metric')).toBe('units');
    expect(screen.getByText(/Categoría vigente y reclasificación histórica/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descargar participación (CSV)' })).toBeInTheDocument();
    expect(categoriesCalls).toEqual([]);

    fireEvent.change(screen.getByLabelText('Métrica de participación'), {
      target: { value: 'amount' },
    });
    await waitFor(() => expect(queries.at(-1)!.get('metric')).toBe('amount'));
  });

  test('Participación hidrata la métrica desde la URL', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: categoryParticipationForUrl(request.url) });
      }),
    );
    renderCategories('/terminal/administracion/categorias?vista=participacion&metric=amount');

    await screen.findByRole('heading', { name: 'Participación por categorías' });
    await waitFor(() => expect(queries[0]!.get('metric')).toBe('amount'));
    expect(screen.getByLabelText('Métrica de participación')).toHaveValue('amount');
  });

  test('los filtros solo afectan a la participación', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/admin/dashboard/category-participation', ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: categoryParticipationForUrl(request.url) });
      }),
    );
    renderCategories('/terminal/administracion/categorias?vista=participacion');
    await screen.findByRole('heading', { name: 'Participación por categorías' });

    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: 'STRIPE' } });
    await waitFor(() => expect(queries.at(-1)!.get('method')).toBe('STRIPE'));
    expect(queries[0]!.get('metric')).toBe('units');
  });

  test('una sección desconocida vuelve al catálogo', async () => {
    renderCategories('/terminal/administracion/categorias?vista=otra');
    expect(await screen.findByText('Catálogo de categorías')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Participación por categorías' }),
    ).not.toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de categorías' });
    expect(within(nav).getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
