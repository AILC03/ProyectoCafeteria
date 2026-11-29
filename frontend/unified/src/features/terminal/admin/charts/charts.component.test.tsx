import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { BarChart } from './BarChart';
import { ColumnChart } from './ColumnChart';
import { DonutChart } from './DonutChart';
import { LineChart } from './LineChart';
import { formatMxnCents } from '../../../../shared/utils/money';

const money = (value: string) => formatMxnCents(value);

describe('LineChart', () => {
  const points = [
    { label: '08:00', value: '1200' },
    { label: '09:00', value: '4800' },
    { label: '10:00', value: '2400' },
  ];

  test('dibuja la serie, describe el máximo y expone datos exactos plegados', () => {
    render(
      <LineChart
        points={points}
        formatValue={money}
        valueLabel="Importe bruto"
        title="Comportamiento de ventas"
      />,
    );
    const figure = screen.getByRole('figure');
    expect(within(figure).getByText('Comportamiento de ventas')).toBeInTheDocument();
    expect(
      within(figure).getByRole('img', { name: /3 intervalos; máximo \$48\.00/ }),
    ).toBeInTheDocument();

    const details = within(figure).getByText('Ver datos').closest('details')!;
    expect(details).not.toHaveAttribute('open');
    const table = within(details).getByRole('table', {
      name: /Comportamiento de ventas — datos exactos/,
    });
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      '08:00',
      '09:00',
      '10:00',
    ]);
    expect(within(table).getByText('$48.00')).toBeInTheDocument();
  });

  test('un solo punto se representa como marcador, no como línea', () => {
    const { container } = render(
      <LineChart
        points={[{ label: 'Hoy', value: '500' }]}
        formatValue={money}
        valueLabel="Importe"
        title="Serie"
      />,
    );
    expect(container.querySelector('path.admin-chart-line-path')).toBeNull();
    expect(container.querySelector('circle.admin-chart-line-point')).not.toBeNull();
  });

  test('cero no inventa una línea ni valores', () => {
    render(
      <LineChart
        points={[{ label: 'Hoy', value: '0' }]}
        formatValue={money}
        valueLabel="Importe"
        title="Serie"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Sin valores para graficar.');
    expect(
      screen.getByRole('img', { name: 'Serie: sin valores en el periodo.' }),
    ).toBeInTheDocument();
  });
});

describe('BarChart', () => {
  test('escala desde cero y conserva nombres largos y valores exactos', () => {
    render(
      <BarChart
        items={[
          { label: 'Americano', value: '100' },
          {
            label: 'Flat White de Especialidad Tostado Medio Origen Único Chiapas',
            value: '400',
          },
        ]}
        formatValue={money}
        valueLabel="Importe"
        title="Más vendidos"
      />,
    );
    const figure = screen.getByRole('figure');
    expect(
      within(figure).getAllByText(
        'Flat White de Especialidad Tostado Medio Origen Único Chiapas',
      ),
    ).toHaveLength(2);
    const fills = figure.querySelectorAll<HTMLElement>('.admin-bar-fill');
    expect(fills[0]!.style.width).toBe('25%');
    expect(fills[1]!.style.width).toBe('100%');
    expect(within(figure).getByRole('img', { name: /máximo \$4\.00/ })).toBeInTheDocument();
  });

  test('no ordena ni agrupa: respeta el orden recibido', () => {
    render(
      <BarChart
        items={[
          { label: 'B', value: '2' },
          { label: 'A', value: '5' },
        ]}
        formatValue={money}
        valueLabel="Importe"
        title="Orden"
      />,
    );
    const labels = Array.from(document.querySelectorAll('.admin-bar-label')).map(
      (node) => node.textContent,
    );
    expect(labels).toEqual(['B', 'A']);
  });

  test('base cero muestra vacío en lugar de barras', () => {
    render(
      <BarChart
        items={[{ label: 'A', value: '0' }]}
        formatValue={money}
        valueLabel="Importe"
        title="Vacío"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Sin valores para graficar.');
    expect(document.querySelector('.admin-bar-fill')).toBeNull();
  });
});

describe('ColumnChart', () => {
  test('usa alturas acotadas y unidad declarada', () => {
    render(
      <ColumnChart
        items={[
          { label: '08', value: '1' },
          { label: '09', value: '2' },
        ]}
        formatValue={(value) => value}
        valueLabel="Tickets"
        title="Actividad"
      />,
    );
    const fills = Array.from(
      document.querySelectorAll<HTMLElement>('.admin-column-fill'),
    ).map((node) => node.style.height);
    expect(fills).toEqual(['80px', '160px']);
    expect(screen.getByText('Tickets: 0 – 2')).toBeInTheDocument();
  });
});

describe('DonutChart', () => {
  test('genera segmentos proporcionales y conserva la participación del servidor', () => {
    render(
      <DonutChart
        items={[
          { label: 'Efectivo', value: '7500', sharePercent: '75.00' },
          { label: 'Tarjeta', value: '2500', sharePercent: '25.00' },
        ]}
        formatValue={money}
        valueLabel="Importe"
        title="Métodos de pago"
      />,
    );
    const segments = document.querySelectorAll('.admin-donut-segment');
    expect(segments).toHaveLength(2);
    const table = screen.getByRole('table', { name: /Métodos de pago — datos exactos/ });
    expect(within(table).getByText('75.00 %')).toBeInTheDocument();
    expect(within(table).getByText('$75.00')).toBeInTheDocument();
  });

  test('sin base no dibuja una dona falsa', () => {
    render(
      <DonutChart
        items={[
          { label: 'Efectivo', value: '0', sharePercent: '0.00' },
          { label: 'Tarjeta', value: '0', sharePercent: '0.00' },
        ]}
        formatValue={money}
        valueLabel="Importe"
        title="Métodos de pago"
      />,
    );
    expect(document.querySelectorAll('.admin-donut-segment')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('Sin base para graficar.');
  });

  test('muestra etiqueta central cuando el consumidor la aporta', () => {
    render(
      <DonutChart
        items={[{ label: 'Único', value: '10' }]}
        formatValue={money}
        valueLabel="Importe"
        title="Dona"
        centerLabel="$0.10"
      />,
    );
    expect(screen.getAllByText('$0.10').length).toBeGreaterThan(0);
    expect(document.querySelector('.admin-donut-center')).toHaveTextContent('$0.10');
  });
});
