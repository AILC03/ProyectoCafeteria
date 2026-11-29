import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SummaryCards } from './SummaryCards';
import type { DashboardSummary } from './summaryApi';

function summary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    generatedAt: '2026-11-24T18:30:00.000Z',
    currency: 'MXN',
    period: {
      from: '2026-11-24T08:00:00.000Z',
      to: '2026-11-25T08:00:00.000Z',
      timeZone: 'America/Tijuana',
      previousFrom: '2026-11-23T08:00:00.000Z',
      previousTo: '2026-11-24T08:00:00.000Z',
    },
    totalCents: '1234500',
    ticketCount: '42',
    averageTicketCents: '29393',
    unitsSold: '87',
    paymentMix: { cashCents: '800000', stripeCents: '434500' },
    comparison: {
      totalCents: { previous: '1000000', change: '234500', changePercent: '23.45' },
      ticketCount: { previous: '38', change: '4', changePercent: '10.53' },
      averageTicketCents: { previous: '26316', change: '3077', changePercent: '11.69' },
      unitsSold: { previous: '80', change: '7', changePercent: '8.75' },
    },
    ...overrides,
  };
}

describe('SummaryCards', () => {
  test('muestra los cuatro indicadores, comparaciones y mezcla sin recalcular', () => {
    render(<SummaryCards summary={summary()} />);
    expect(screen.getByText('Ventas registradas')).toBeInTheDocument();
    expect(screen.getByText('$12,345.00')).toBeInTheDocument();
    expect(screen.getByText(/\+23\.45 %/)).toBeInTheDocument();
    expect(screen.getByText('$8,000.00')).toBeInTheDocument();
    expect(screen.getByText('$4,345.00')).toBeInTheDocument();
    expect(screen.getByText(/Actualizado:/)).toBeInTheDocument();
    expect(screen.queryByText('No hay ventas registradas en este periodo.')).not.toBeInTheDocument();
  });

  test('sin tickets muestra cero real y «Sin comparación», nunca NaN', () => {
    render(
      <SummaryCards
        summary={summary({
          totalCents: '0',
          ticketCount: '0',
          averageTicketCents: '0',
          unitsSold: '0',
          paymentMix: { cashCents: '0', stripeCents: '0' },
          comparison: {
            totalCents: { previous: '0', change: '0', changePercent: null },
            ticketCount: { previous: '0', change: '0', changePercent: null },
            averageTicketCents: { previous: '0', change: '0', changePercent: null },
            unitsSold: { previous: '0', change: '0', changePercent: null },
          },
        })}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('No hay ventas registradas');
    expect(screen.getAllByText(/Sin comparación/)).toHaveLength(4);
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });

  test('conserva importes exactos por encima de MAX_SAFE_INTEGER', () => {
    render(
      <SummaryCards
        summary={summary({
          totalCents: '9007199254740993',
          averageTicketCents: '9007199254740993',
          paymentMix: { cashCents: '9007199254740993', stripeCents: '0' },
          comparison: {
            totalCents: { previous: '0', change: '9007199254740993', changePercent: null },
            ticketCount: { previous: '0', change: '1', changePercent: null },
            averageTicketCents: { previous: '0', change: '9007199254740993', changePercent: null },
            unitsSold: { previous: '0', change: '1', changePercent: null },
          },
        })}
      />,
    );
    expect(screen.getAllByText('$90,071,992,547,409.93').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\d\.\d{3}e\+/)).not.toBeInTheDocument();
  });
});
