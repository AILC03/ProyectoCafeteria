import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { SessionProvider } from '../../../../shared/auth/SessionProvider';
import { AdminCashPage } from './AdminCashPage';

const fixedNow = () => new Date('2026-11-27T18:00:00.000Z');

function renderCash(path = '/terminal/administracion/caja') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminCashPage now={fixedNow} />
    </MemoryRouter>,
  );
}

const session = {
  id: '7',
  employeeId: '2',
  employeeName: 'Caja Uno',
  employeeUsername: 'caja1',
  openedAt: '2026-11-26T15:00:00.000000Z',
  closedAt: '2026-11-26T23:10:00.000000Z',
  closedByEmployeeId: '2',
  closedByName: 'Caja Uno',
  exceptionalCloseReason: null,
  openingAmountCents: '50000',
  cashSalesCents: '120000',
  successfulPayments: '12',
  computedExpectedCashCents: '170000',
  expectedCashCents: '170000',
  countedCashCents: '165000',
  differenceCents: '-5000',
};

const summary = {
  sessionCount: '1',
  closedCount: '1',
  openCount: '0',
  shortageCents: '-5000',
  surplusCents: '0',
  differenceCount: '1',
};

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => invalidateCsrfToken());

describe('Administración → Caja', () => {
  test('muestra faltantes y sobrantes separados sin abrir ni cerrar cajas', async () => {
    const requests: string[] = [];
    server.use(
      http.get('/api/v1/admin/cash-sessions', ({ request }) => {
        requests.push(request.url);
        return HttpResponse.json({ data: [session], summary, page: { limit: 20, nextCursor: null } });
      }),
    );
    renderCash();

    expect(await screen.findByRole('heading', { name: 'Historial de caja' })).toBeInTheDocument();
    expect(await screen.findByText('Faltante total')).toBeInTheDocument();
    expect(screen.getByText('Sobrante total')).toBeInTheDocument();
    expect(screen.getAllByText('Faltante $50.00').length).toBeGreaterThan(0);
    expect(screen.getByText('Caja Uno')).toBeInTheDocument();
    expect(screen.getByText('@caja1')).toBeInTheDocument();
    expect(requests.every((url) => url.includes('/admin/cash-sessions'))).toBe(true);
    expect(requests.every((url) => !url.includes('/cash-sessions/current'))).toBe(true);
  });

  test('el detalle explica el cálculo del esperado y la diferencia', async () => {
    server.use(
      http.get('/api/v1/admin/cash-sessions', () =>
        HttpResponse.json({ data: [session], summary, page: { limit: 20, nextCursor: null } }),
      ),
    );
    renderCash();

    fireEvent.click(await screen.findByRole('button', { name: 'Detalle' }));
    const detail = screen.getByRole('region', { name: 'Caja #7' });
    expect(within(detail).getByText('Esperado calculado (fondo + efectivo)')).toBeInTheDocument();
    expect(within(detail).getByText('Efectivo contado')).toBeInTheDocument();
    expect(within(detail).getAllByText('$1,700.00').length).toBeGreaterThan(0);
    expect(within(detail).getByText('$1,650.00')).toBeInTheDocument();
  });

  test('sin cajas muestra un estado vacío verificable', async () => {
    server.use(
      http.get('/api/v1/admin/cash-sessions', () =>
        HttpResponse.json({
          data: [],
          summary: {
            sessionCount: '0',
            closedCount: '0',
            openCount: '0',
            shortageCents: '0',
            surplusCents: '0',
            differenceCount: '0',
          },
          page: { limit: 20, nextCursor: null },
        }),
      ),
    );
    renderCash();
    expect(
      await screen.findByText('No hay cajas que coincidan con el periodo y los filtros.'),
    ).toBeInTheDocument();
  });

  test('una respuesta no verificable no se presenta como historial', async () => {
    server.use(
      http.get('/api/v1/admin/cash-sessions', () =>
        HttpResponse.json({ data: [session], summary, page: { limit: 20, nextCursor: null, extra: true } }),
      ),
    );
    renderCash();
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se puede verificar/i);
  });

  test('la sección activa viene de la URL y se marca con aria-current', async () => {
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({
          data: {
            id: '1',
            name: 'Ana',
            role: 'ADMINISTRADOR',
            accountType: 'STAFF',
            mustChangePin: false,
          },
        }),
      ),
      http.get('/api/v1/auth/csrf', () => HttpResponse.json({ data: { csrfToken: 'test' } })),
      http.get('/api/v1/admin/cash-sessions', () =>
        HttpResponse.json({ data: [], summary, page: { limit: 20, nextCursor: null } }),
      ),
      http.get('/api/v1/cash-sessions/current', () => HttpResponse.json({ data: null })),
    );
    render(
      <MemoryRouter initialEntries={['/terminal/administracion/caja?vista=turno']}>
        <SessionProvider>
          <AdminCashPage now={fixedNow} />
        </SessionProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Caja del turno' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de caja' });
    expect(within(nav).getByRole('link', { name: 'Caja del turno' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('heading', { name: 'Historial de caja' })).not.toBeInTheDocument();
  });

  test('una sección desconocida vuelve a Historial sin mostrar otro contenido', async () => {
    server.use(
      http.get('/api/v1/admin/cash-sessions', () =>
        HttpResponse.json({ data: [], summary, page: { limit: 20, nextCursor: null } }),
      ),
    );
    renderCash('/terminal/administracion/caja?vista=no-existe');

    expect(await screen.findByRole('heading', { name: 'Historial de caja' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Caja del turno' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Historial de caja' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('Caja del turno no consulta el historial', async () => {
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({
          data: {
            id: '1',
            name: 'Ana',
            role: 'ADMINISTRADOR',
            accountType: 'STAFF',
            mustChangePin: false,
          },
        }),
      ),
      http.get('/api/v1/auth/csrf', () => HttpResponse.json({ data: { csrfToken: 'test' } })),
      http.get('/api/v1/admin/cash-sessions', () => {
        calls.push('history');
        return HttpResponse.json({ data: [], summary, page: { limit: 20, nextCursor: null } });
      }),
      http.get('/api/v1/cash-sessions/current', () => {
        calls.push('current');
        return HttpResponse.json({ data: null });
      }),
    );
    render(
      <MemoryRouter initialEntries={['/terminal/administracion/caja?vista=turno']}>
        <SessionProvider>
          <AdminCashPage now={fixedNow} />
        </SessionProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Caja del turno' })).toBeInTheDocument();
    await waitFor(() => expect(calls).toContain('current'));
    expect(calls).not.toContain('history');
  });

  test('Historial no consulta la caja actual', async () => {
    const calls: string[] = [];
    server.use(
      http.get('/api/v1/admin/cash-sessions', () => {
        calls.push('history');
        return HttpResponse.json({ data: [], summary, page: { limit: 20, nextCursor: null } });
      }),
      http.get('/api/v1/cash-sessions/current', () => {
        calls.push('current');
        return HttpResponse.json({ data: null });
      }),
    );
    renderCash();
    await screen.findByRole('heading', { name: 'Historial de caja' });
    await waitFor(() => expect(calls).toContain('history'));
    expect(calls).not.toContain('current');
  });
});
