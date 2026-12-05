import { fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { server } from '../../../test/server';
import { KitchenHistory, parseKitchenHistory } from './KitchenHistory';

describe('historial reciente de cocina', () => {
  test('muestra folio, hora y snapshots sin acciones de preparación ni escrituras', async () => {
    const writes: string[] = [];
    server.use(http.get('/api/v1/preparation/orders/history', () => HttpResponse.json({
      data: [{ id: '7', folio: 'A000007', customerName: 'Cliente Uno', guestName: null, readyAt: '2026-11-28T18:00:00Z', items: [
        { productName: 'Latte', quantity: 2, options: [{ groupName: 'Leche', optionName: 'Entera' }] },
      ] }], page: { limit: 20, nextCursor: null },
    })), http.post('/api/v1/orders/7/ready', () => { writes.push('ready'); return new HttpResponse(null, { status: 204 }); }));
    render(<KitchenHistory />);
    expect(await screen.findByRole('heading', { name: 'Orden A000007' })).toBeInTheDocument();
    expect(screen.getByText('Cliente: Cliente Uno')).toBeInTheDocument();
    expect(screen.getByText('2 × Latte')).toBeInTheDocument();
    expect(screen.getByText('Leche: Entera')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Marcar.*LISTO/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar historial' }));
    expect(await screen.findByText('2 × Latte')).toBeInTheDocument();
    expect(writes).toEqual([]);
  });
  test('rechaza respuestas que no contienen artículos verificables', () => {
    expect(() => parseKitchenHistory({ data: [{ id: '7' }], page: { limit: 20, nextCursor: null } })).toThrow();
  });
});
