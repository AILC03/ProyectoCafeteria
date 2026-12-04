import type { FormEvent } from 'react';
import { BUSINESS_TIME_ZONE, PERIOD_OPTIONS, type PeriodRange } from './periods';
import type { SummaryMethod } from './periodFilter';

function dateLabel(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: 'medium',
  }).format(new Date(iso));
}

export function rangeLabel(period: PeriodRange): string {
  const end = new Date(Date.parse(period.to) - 1).toISOString();
  return `${dateLabel(period.from)} – ${dateLabel(end)}`;
}

/**
 * Controles del periodo del dashboard (DA2-02). Presentacional: no consulta,
 * no valida rangos y no calcula límites; recibe estado y acciones ya resueltos.
 */
export function PeriodFilters({
  period,
  method,
  customStart,
  customEnd,
  filterError,
  onChoosePreset,
  onCustomStartChange,
  onCustomEndChange,
  onApply,
  onMethodChange,
}: {
  period: PeriodRange;
  method: SummaryMethod;
  customStart: string;
  customEnd: string;
  filterError: string | null;
  onChoosePreset: (preset: Exclude<PeriodRange['preset'], 'custom'>) => void;
  onCustomStartChange: (value: string) => void;
  onCustomEndChange: (value: string) => void;
  onApply: () => void;
  onMethodChange: (method: SummaryMethod) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    onApply();
  }

  return (
    <form className="dashboard-filters" onSubmit={submit}>
      <fieldset>
        <legend>Periodo</legend>
        <div className="dashboard-presets">
          {PERIOD_OPTIONS.map((option) => (
            <button
              type="button"
              key={option.id}
              aria-pressed={period.preset === option.id}
              onClick={() => onChoosePreset(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="dashboard-custom">
        <label>
          Desde
          <input
            type="date"
            value={customStart}
            onChange={(event) => onCustomStartChange(event.target.value)}
            required
            aria-invalid={filterError !== null}
            aria-describedby={filterError !== null ? 'dashboard-filter-error' : undefined}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={customEnd}
            onChange={(event) => onCustomEndChange(event.target.value)}
            required
            aria-invalid={filterError !== null}
            aria-describedby={filterError !== null ? 'dashboard-filter-error' : undefined}
          />
        </label>
        <button type="submit">Aplicar rango</button>
        <label>
          Método de pago
          <select
            value={method}
            onChange={(event) => onMethodChange(event.target.value as SummaryMethod)}
          >
            <option value="ALL">Todos</option>
            <option value="CASH">Efectivo</option>
            <option value="STRIPE">Tarjeta</option>
          </select>
        </label>
      </div>
      <p className="dashboard-period-label">
        <strong>{period.label}</strong> · {rangeLabel(period)}
      </p>
      {filterError !== null && (
        <p id="dashboard-filter-error" role="alert">
          {filterError}
        </p>
      )}
    </form>
  );
}
