import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearIdempotencyOperations } from '../../../../shared/api/idempotency';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { APPEARANCE_DEFAULTS } from '../../../../shared/theme/theme';
import { server } from '../../../../test/server';
import { AdminAppearancePage } from './AdminAppearancePage';

const appearance = {
  colors: APPEARANCE_DEFAULTS,
  defaults: APPEARANCE_DEFAULTS,
};

beforeEach(() => { setCsrfToken('csrf-test'); });
afterEach(() => {
  invalidateCsrfToken();
  clearIdempotencyOperations();
});

describe('administración de apariencia', () => {
  it('carga ambos paneles y bloquea un HEX inválido', async () => {
    server.use(http.get('/api/v1/admin/store/appearance', () => HttpResponse.json({ data: appearance })));
    render(<AdminAppearancePage />);
    expect(await screen.findByRole('heading', { name: 'Apariencia' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Cliente' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Terminal' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('HEX de marca de Cliente'), { target: { value: '#FFF' } });
    expect(screen.getByRole('button', { name: 'Guardar apariencia' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('HEX');
  });

  it('guarda un cambio válido y restaura solo la aplicación elegida', async () => {
    let body: unknown = null;
    server.use(
      http.get('/api/v1/admin/store/appearance', () => HttpResponse.json({ data: appearance })),
      http.put('/api/v1/admin/store/appearance', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ data: body });
      }),
    );
    render(<AdminAppearancePage />);
    await screen.findByRole('heading', { name: 'Apariencia' });
    fireEvent.change(screen.getByLabelText('HEX de marca de Cliente'), { target: { value: '#1F4D3A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar apariencia' }));
    expect(await screen.findByText(/Apariencia guardada/)).toBeInTheDocument();
    expect(body).toMatchObject({ client: { brand: '#1F4D3A' } });

    const clientPanel = screen.getByRole('region', { name: 'Cliente' });
    fireEvent.click(within(clientPanel).getByRole('button', { name: 'Restaurar originales' }));
    await waitFor(() => expect(body).toMatchObject({
      client: APPEARANCE_DEFAULTS.client,
      terminal: APPEARANCE_DEFAULTS.terminal,
    }));
  });
});
