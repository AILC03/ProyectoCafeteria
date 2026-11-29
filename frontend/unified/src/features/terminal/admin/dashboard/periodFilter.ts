import { useState } from 'react';
import {
  createCustomPeriod,
  createPresetPeriod,
  defaultPeriod,
  type PeriodPreset,
  type PeriodRange,
} from './periods';
import type { DashboardMethod } from './summaryApi';

export type SummaryMethod = 'ALL' | DashboardMethod;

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
};

/**
 * Estado del filtro de periodo del dashboard (DA2-02).
 *
 * Solo gestiona selección y validación de entrada: los límites IANA, presets y
 * conversión a UTC siguen en `periods.ts`. No consulta ni calcula métricas.
 */
export function useDashboardPeriodFilter(now: () => Date): DashboardPeriodFilter {
  const [period, setPeriod] = useState<PeriodRange>(() => defaultPeriod(now()));
  const [method, setMethod] = useState<SummaryMethod>('ALL');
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
  };
}
