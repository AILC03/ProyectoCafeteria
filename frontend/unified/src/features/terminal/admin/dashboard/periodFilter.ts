import { useState } from 'react';
import {
  createCustomPeriod,
  createPresetPeriod,
  defaultPeriod,
  periodRangeFromInstants,
  type PeriodPreset,
  type PeriodRange,
} from './periods';
import type { DashboardMethod } from './summaryApi';

export type SummaryMethod = 'ALL' | DashboardMethod;

export type InitialDashboardFilter = {
  from?: string;
  to?: string;
  method?: SummaryMethod;
};

export type DashboardPeriodFilter = {
  period: PeriodRange;
  method: SummaryMethod;
  customStart: string;
  customEnd: string;
  filterError: string | null;
  choosePreset: (preset: Exclude<PeriodPreset, 'custom'>) => void;
  changeMethod: (method: SummaryMethod) => void;
  changeCustomStart: (value: string) => void;
  changeCustomEnd: (value: string) => void;
  /** Devuelve `false` sin cambiar el periodo si el rango no es válido. */
  applyCustom: () => boolean;
  /** Aplica un periodo ya validado procedente de la URL (Atrás/Adelante, enlace). */
  hydrate: (next: InitialDashboardFilter) => void;
};

/**
 * Estado del filtro de periodo del dashboard (DA2-02).
 *
 * Solo gestiona selección y validación de entrada: los límites IANA, presets y
 * conversión a UTC siguen en `periods.ts`. No consulta ni calcula métricas.
 */
export function useDashboardPeriodFilter(
  now: () => Date,
  initial: InitialDashboardFilter = {},
): DashboardPeriodFilter {
  const [period, setPeriod] = useState<PeriodRange>(() => {
    if (initial.from !== undefined && initial.to !== undefined) {
      try {
        return periodRangeFromInstants(initial.from, initial.to);
      } catch {
        return defaultPeriod(now());
      }
    }
    return defaultPeriod(now());
  });
  const [method, setMethod] = useState<SummaryMethod>(initial.method ?? 'ALL');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [filterError, setFilterError] = useState<string | null>(null);

  function choosePreset(preset: Exclude<PeriodPreset, 'custom'>): void {
    setFilterError(null);
    setPeriod(createPresetPeriod(preset, now()));
  }

  function changeMethod(next: SummaryMethod): void {
    setFilterError(null);
    setMethod(next);
  }

  function changeCustomStart(value: string): void {
    setFilterError(null);
    setCustomStart(value);
  }

  function changeCustomEnd(value: string): void {
    setFilterError(null);
    setCustomEnd(value);
  }

  function applyCustom(): boolean {
    try {
      setPeriod(createCustomPeriod(customStart, customEnd));
      setFilterError(null);
      return true;
    } catch (reason) {
      setFilterError(reason instanceof TypeError ? reason.message : 'El rango no es válido.');
      return false;
    }
  }

  function hydrate(next: InitialDashboardFilter): void {
    setFilterError(null);
    if (next.from !== undefined && next.to !== undefined) {
      try {
        setPeriod(periodRangeFromInstants(next.from, next.to));
      } catch {
        setPeriod(defaultPeriod(now()));
      }
    } else {
      setPeriod(defaultPeriod(now()));
    }
    setMethod(next.method ?? 'ALL');
  }

  return {
    period,
    method,
    customStart,
    customEnd,
    filterError,
    choosePreset,
    changeMethod,
    changeCustomStart,
    changeCustomEnd,
    applyCustom,
    hydrate,
  };
}
