import { fireEvent, render, screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, test, vi } from 'vitest';
import { server } from '../../../../test/server';
import { setCsrfToken } from '../../../../shared/api/client';
import { AdminPreparationAreasPage } from './AdminPreparationAreasPage';

const area = {
  id: '1', name: 'Principal', isActive: true, categoryCount: '2',
  categories: [
    { id: '10', name: 'Bebidas', isActive: true },
    { id: '11', name: 'Alimentos', isActive: true },
  ],
};

describe('Administración → Áreas de Preparación', () => {
  test('lista áreas y crea una nueva desde el diálogo', async () => {
    setCsrfToken('csrf-test');
    const bodies: unknown[] = [];
    server.use(
      http.get('/api/v1/admin/preparation-areas', () => HttpResponse.json({ data: [area] })),
      http.get('/api/v1/admin/categories', () => HttpResponse.json({
        data: [{ id: '10', name: 'Bebidas', isActive: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', preparationAreaId: '1', preparationAreaName: 'Principal' }],
        page: { limit: 20, nextCursor: null },
      })),
      http.post('/api/v1/admin/preparation-areas', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ data: { ...area, id: '2', name: 'Barra', categoryCount: '0', categories: [] } }, { status: 201 });
      }),
    );
    render(<AdminPreparationAreasPage />);
    expect(await screen.findByText('Principal')).toBeInTheDocument();
    expect(screen.getByText('2 categoría(s)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Añadir área' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir área' });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Barra' } });
    fireEvent.click(screen.getByLabelText(/Bebidas/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Barra creada.')).toBeInTheDocument();
    expect(bodies).toEqual([{ name: 'Barra', categoryIds: ['10'] }]);
  });

  test('deshabilita y elimina con confirmación', async () => {
    setCsrfToken('csrf-test');
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/admin/preparation-areas', () => HttpResponse.json({ data: [area] })),
      http.get('/api/v1/admin/categories', () => HttpResponse.json({
        data: [{ id: '10', name: 'Bebidas', isActive: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', preparationAreaId: '1', preparationAreaName: 'Principal' }],
        page: { limit: 20, nextCursor: null },
      })),
      http.patch('/api/v1/admin/preparation-areas/1', async ({ request }) => {
        calls.push(JSON.stringify(await request.json()));
        return HttpResponse.json({ data: { ...area, isActive: false } });
      }),
      http.delete('/api/v1/admin/preparation-areas/1', () => {
        calls.push('delete');
        return HttpResponse.json({ data: { id: '1', name: 'Principal' } });
      }),
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AdminPreparationAreasPage />);
    await screen.findByText('Principal');
    fireEvent.click(screen.getByRole('button', { name: 'Deshabilitar' }));
    expect(await screen.findByText('Principal deshabilitada.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('Principal eliminada.')).toBeInTheDocument();
    expect(calls).toEqual([JSON.stringify({ isActive: false }), 'delete']);
    confirm.mockRestore();
  });
});
