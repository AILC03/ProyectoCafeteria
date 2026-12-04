import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { PeriodFilters } from './PeriodFilters';
import { defaultPeriod } from './periods';

const now = new Date('2026-11-24T20:00:00.000Z');

function renderFilters(overrides: Partial<Parameters<typeof PeriodFilters>[0]> = {}) {
  const props: Parameters<typeof PeriodFilters>[0] = {
    period: defaultPeriod(now),
    method: 'ALL',
    customStart: '',
    customEnd: '',
    filterError: null,
    onChoosePreset: () => undefined,
    onCustomStartChange: () => undefined,
    onCustomEndChange: () => undefined,
    onApply: () => undefined,
    onMethodChange: () => undefined,
    ...overrides,
  };
  return render(<PeriodFilters {...props} />);
}

/** Los campos de fecha son controlados: el contenedor debe reflejar lo tecleado. */
function StatefulFilters({
  onApply,
  onChoosePreset,
  onMethodChange,
}: {
  onApply: () => void;
  onChoosePreset: (preset: 'today' | 'last7' | 'last30') => void;
  onMethodChange: (method: 'ALL' | 'CASH' | 'STRIPE') => void;
}) {
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [method, setMethod] = useState<'ALL' | 'CASH' | 'STRIPE'>('ALL');
  return (
    <PeriodFilters
      period={defaultPeriod(now)}
      method={method}
      customStart={customStart}
      customEnd={customEnd}
      filterError={null}
      onChoosePreset={onChoosePreset}
      onCustomStartChange={setCustomStart}
      onCustomEndChange={setCustomEnd}
      onApply={onApply}
      onMethodChange={(next) => {
        setMethod(next);
        onMethodChange(next);
      }}
    />
  );
}

describe('PeriodFilters', () => {
  test('marca el preset activo y envía el formulario con Aplicar rango', () => {
    const onApply = vi.fn();
    render(
      <StatefulFilters
        onApply={onApply}
        onChoosePreset={() => undefined}
        onMethodChange={() => undefined}
      />,
    );

    const presets = screen.getByRole('group', { name: 'Periodo' });
    expect(presets).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Últimos 7 días' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar rango' }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  test('notifica preset, fechas y método sin filtrar por su cuenta', () => {
    const onChoosePreset = vi.fn();
    const onCustomStartChange = vi.fn();
    const onCustomEndChange = vi.fn();
    const onMethodChange = vi.fn();
    renderFilters({ onChoosePreset, onCustomStartChange, onCustomEndChange, onMethodChange });

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 días' }));
    expect(onChoosePreset).toHaveBeenCalledWith('last30');

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-02' } });
    expect(onCustomStartChange).toHaveBeenCalledWith('2026-11-01');
    expect(onCustomEndChange).toHaveBeenCalledWith('2026-11-02');

    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: 'STRIPE' } });
    expect(onMethodChange).toHaveBeenCalledWith('STRIPE');
  });

  test('un rango inválido es visible y accesible sin ocultarlo como cero', () => {
    renderFilters({ filterError: 'El rango de fechas no es válido.' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('id', 'dashboard-filter-error');
    expect(alert).toHaveTextContent('El rango de fechas no es válido.');
    expect(screen.getByLabelText('Desde')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Desde')).toHaveAttribute(
      'aria-describedby',
      'dashboard-filter-error',
    );
    expect(screen.getByLabelText('Hasta')).toHaveAttribute('aria-invalid', 'true');
  });

  test('muestra el rango efectivo con etiqueta legible', () => {
    renderFilters();
    expect(screen.getByText('Hoy', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/24 nov 2026/)).toBeInTheDocument();
  });
});
