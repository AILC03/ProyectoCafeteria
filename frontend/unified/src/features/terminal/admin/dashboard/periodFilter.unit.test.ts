import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDashboardPeriodFilter } from './periodFilter';

const now = () => new Date('2026-11-24T20:00:00.000Z');

describe('useDashboardPeriodFilter', () => {
  test('inicia en Hoy con límites de America/Tijuana', () => {
    const { result } = renderHook(() => useDashboardPeriodFilter(now));
    expect(result.current.period.preset).toBe('today');
    expect(result.current.period.from).toBe('2026-11-24T08:00:00.000Z');
    expect(result.current.period.to).toBe('2026-11-25T08:00:00.000Z');
    expect(result.current.method).toBe('ALL');
    expect(result.current.filterError).toBeNull();
  });

  test('cambiar preset recalcula límites sin conservar el error anterior', () => {
    const { result } = renderHook(() => useDashboardPeriodFilter(now));
    act(() => result.current.changeCustomStart('2026-11-10'));
    act(() => result.current.changeCustomEnd('2026-11-01'));
    act(() => {
      result.current.applyCustom();
    });
    expect(result.current.filterError).not.toBeNull();

    act(() => result.current.choosePreset('last7'));
    expect(result.current.period.preset).toBe('last7');
    expect(result.current.period.from).toBe('2026-11-18T08:00:00.000Z');
    expect(result.current.period.to).toBe('2026-11-25T08:00:00.000Z');
    expect(result.current.filterError).toBeNull();
  });

  test('aplica un rango personalizado inclusivo y usa to exclusivo', () => {
    const { result } = renderHook(() => useDashboardPeriodFilter(now));
    act(() => result.current.changeCustomStart('2026-11-01'));
    act(() => result.current.changeCustomEnd('2026-11-03'));
    let applied: boolean | undefined;
    act(() => {
      applied = result.current.applyCustom();
    });
    expect(applied).toBe(true);
    expect(result.current.period.preset).toBe('custom');
    expect(result.current.period.from).toBe('2026-11-01T07:00:00.000Z');
    expect(result.current.period.to).toBe('2026-11-04T08:00:00.000Z');
  });

  test('un rango inválido no cambia el periodo vigente ni consulta', () => {
    const { result } = renderHook(() => useDashboardPeriodFilter(now));
    const before = result.current.period;
    act(() => result.current.changeCustomStart('2026-11-05'));
    act(() => result.current.changeCustomEnd('2026-11-01'));
    let applied: boolean | undefined;
    act(() => {
      applied = result.current.applyCustom();
    });
    expect(applied).toBe(false);
    expect(result.current.period).toBe(before);
    expect(result.current.filterError).toMatch(/posterior/);
  });

  test('el método de pago se conserva y limpiar el error no altera el periodo', () => {
    const { result } = renderHook(() => useDashboardPeriodFilter(now));
    act(() => result.current.changeMethod('CASH'));
    expect(result.current.method).toBe('CASH');
    act(() => result.current.changeCustomStart('2026-11-02'));
    expect(result.current.customStart).toBe('2026-11-02');
    expect(result.current.filterError).toBeNull();
  });
});
