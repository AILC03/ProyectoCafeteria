import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearIdempotencyOperations } from '../../../../shared/api/idempotency';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminStorePage } from './AdminStorePage';

const days = Array.from({ length: 7 }, (_, dayOfWeek) => ({
  dayOfWeek,
  isOpen: true,
  opensAt: '08:00',
  closesAt: '22:00',
}));
const settings = {
  isPaused: false,
  pausedAt: null,
  warningMinutes: 30,
  timeZone: 'America/Tijuana',
  hours: days,
};

beforeEach(() => { setCsrfToken('csrf-test'); });
afterEach(() => {
  invalidateCsrfToken();
  clearIdempotencyOperations();
});

describe('administración del horario', () => {
  it('carga los siete días y pausa pedidos con motivo', async () => {
    let pauseBody: unknown = null;
    server.use(
      http.get('/api/v1/admin/store', () => HttpResponse.json({ data: settings })),
      http.patch('/api/v1/admin/store/pause', async ({ request }) => {
        pauseBody = await request.json();
        return HttpResponse.json({ data: { isPaused: true, pausedAt: '2026-12-10T20:00:00.000Z' } });
      }),
    );
    render(<AdminStorePage />);
    expect(await screen.findByRole('heading', { name: 'Horario de pedidos' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Guardar horario' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Motivo (opcional)'), { target: { value: 'Mantenimiento' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pausar pedidos' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Pedidos pausados');
    expect(pauseBody).toEqual({ paused: true, reason: 'Mantenimiento' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reanudar pedidos' })).toBeInTheDocument());
  });

  it('envía los siete días al guardar el horario', async () => {
    let putBody: unknown = null;
    server.use(
      http.get('/api/v1/admin/store', () => HttpResponse.json({ data: settings })),
      http.put('/api/v1/admin/store/hours', async ({ request }) => {
        putBody = await request.json();
        return HttpResponse.json({ data: { timeZone: 'America/Tijuana', hours: days } });
      }),
    );
    render(<AdminStorePage />);
    await screen.findByRole('heading', { name: 'Horario de pedidos' });
    fireEvent.change(screen.getByLabelText('Hora de apertura del lunes'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar horario' }));
    expect(await screen.findByText(/Horario guardado/)).toBeInTheDocument();
    expect(putBody).toMatchObject({ days: expect.arrayContaining([
      expect.objectContaining({ dayOfWeek: 1, opensAt: '09:00' }),
    ]) });
  });
});
