import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Columns, Search, Sliders } from 'lucide-react';
import { PosDialog } from '../../pos/PosDialog';
import {
  OPCIONES_HORAS,
  OPCIONES_PDF_DEFAULT,
  type OpcionItem,
  type OpcionesPdf,
  type RangoFechas,
  type RangoHoras,
  type RangoNumerico,
} from './reportesConfig';

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function useClickOutside(
  ref: React.RefObject<HTMLElement | null>,
  onClose: () => void,
  active: boolean,
) {
  useEffect(() => {
    if (!active) return;
    const onMouse = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onMouse);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouse);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, onClose, active]);
}

export const SearchableSelect: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: OpcionItem[];
  placeholderTodos?: string;
}> = ({ label, value, onChange, options, placeholderTodos = 'Todos' }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useClickOutside(ref, () => setOpen(false), open);

  const sorted = useMemo(
    () => [...options].sort((a, b) => a.label.localeCompare(b.label, 'es')),
    [options],
  );

  const filtradas = useMemo(() => {
    const nq = normalizar(q);
    if (!nq) return sorted;
    return sorted.filter((o) => normalizar(o.label).includes(nq));
  }, [sorted, q]);

  const selectedLabel = options.find((o) => o.value === value)?.label || placeholderTodos;

  return (
    <div ref={ref} className="rep-dropdown-wrap">
      <label htmlFor={id} className="rep-label">
        {label}
      </label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="rep-ctrl rep-dropdown-trigger"
      >
        <span className="rep-truncate">{selectedLabel}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      {open && (
        <div className="rep-popover">
          <div className="rep-popover-search">
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar opción…"
              autoFocus
              className="rep-ctrl"
            />
            <Search size={14} className="rep-popover-search-icon" aria-hidden="true" />
          </div>
          <div className="rep-popover-list">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
                setQ('');
              }}
              className={`rep-popover-item${!value ? ' active' : ''}`}
            >
              {placeholderTodos}
            </button>
            {filtradas.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setQ('');
                }}
                className={`rep-popover-item${value === opt.value ? ' active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
            {filtradas.length === 0 && <div className="rep-popover-empty">Sin coincidencias</div>}
          </div>
        </div>
      )}
    </div>
  );
};

export const MultiSelectDropdown: React.FC<{
  label: string;
  values: string[];
  onChange: (vals: string[]) => void;
  options: OpcionItem[];
  searchable?: boolean;
  placeholderTodos?: string;
}> = ({
  label,
  values,
  onChange,
  options,
  searchable = false,
  placeholderTodos = 'Todos',
}) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useClickOutside(ref, () => setOpen(false), open);

  const sorted = useMemo(
    () => (searchable ? [...options].sort((a, b) => a.label.localeCompare(b.label, 'es')) : options),
    [options, searchable],
  );

  const filtradas = useMemo(() => {
    const nq = normalizar(q);
    if (!nq) return sorted;
    return sorted.filter((o) => normalizar(o.label).includes(nq));
  }, [sorted, q]);

  const toggleVal = (val: string) => {
    if (values.includes(val)) onChange(values.filter((v) => v !== val));
    else onChange([...values, val]);
  };

  const buttonText =
    values.length === 0
      ? placeholderTodos
      : values.length === 1
        ? options.find((o) => o.value === values[0])?.label || '1 seleccionado'
        : `${values.length} seleccionados`;

  return (
    <div ref={ref} className="rep-dropdown-wrap">
      <label htmlFor={id} className="rep-label">
        {label}
      </label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="rep-ctrl rep-dropdown-trigger"
      >
        <span className="rep-truncate">{buttonText}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      {open && (
        <div className="rep-popover">
          {searchable && (
            <div className="rep-popover-search">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar opción…"
                autoFocus
                className="rep-ctrl"
              />
              <Search size={14} className="rep-popover-search-icon" aria-hidden="true" />
            </div>
          )}
          <div className="rep-popover-list">
            <label className="rep-check-item rep-check-all">
              <input
                type="checkbox"
                checked={values.length === 0}
                onChange={() => onChange([])}
              />
              <span>{placeholderTodos}</span>
            </label>
            {filtradas.map((opt) => (
              <label key={opt.value} className="rep-check-item">
                <input
                  type="checkbox"
                  checked={values.includes(opt.value)}
                  onChange={() => toggleVal(opt.value)}
                />
                <span className="rep-truncate">{opt.label}</span>
              </label>
            ))}
            {filtradas.length === 0 && <div className="rep-popover-empty">Sin coincidencias</div>}
          </div>
        </div>
      )}
    </div>
  );
};

export const NumberRangeInput: React.FC<{
  label: string;
  value: RangoNumerico;
  onChange: (val: RangoNumerico) => void;
  error?: string;
  isCurrency?: boolean;
}> = ({ label, value, onChange, error, isCurrency }) => {
  const idMin = useId();
  const idMax = useId();
  return (
    <div className="rep-field">
      <span className="rep-label">
        {label} {isCurrency ? '(MXN)' : ''}
      </span>
      <div className="rep-range-pair">
        <input
          id={idMin}
          type="number"
          step="any"
          placeholder="Mín."
          aria-label={`${label} mínimo`}
          value={value.min}
          onChange={(e) => onChange({ ...value, min: e.target.value })}
          className={`rep-ctrl${error ? ' rep-ctrl-error' : ''}`}
        />
        <input
          id={idMax}
          type="number"
          step="any"
          placeholder="Máx."
          aria-label={`${label} máximo`}
          value={value.max}
          onChange={(e) => onChange({ ...value, max: e.target.value })}
          className={`rep-ctrl${error ? ' rep-ctrl-error' : ''}`}
        />
      </div>
      {error && (
        <p role="alert" className="rep-field-error">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

export const DateRangeInput: React.FC<{
  label: string;
  value: RangoFechas;
  onChange: (val: RangoFechas) => void;
  error?: string;
}> = ({ label, value, onChange, error }) => (
  <div className="rep-field">
    <span className="rep-label">{label}</span>
    <div className="rep-range-pair">
      <input
        type="date"
        aria-label={`${label} desde`}
        value={value.desde}
        onChange={(e) => onChange({ ...value, desde: e.target.value })}
        className="rep-ctrl"
      />
      <input
        type="date"
        aria-label={`${label} hasta`}
        value={value.hasta}
        onChange={(e) => onChange({ ...value, hasta: e.target.value })}
        className={`rep-ctrl${error ? ' rep-ctrl-error' : ''}`}
      />
    </div>
    {error && (
      <p role="alert" className="rep-field-error">
        <AlertCircle size={13} aria-hidden="true" />
        <span>{error}</span>
      </p>
    )}
  </div>
);

export const HourRangeSelect: React.FC<{
  label: string;
  value: RangoHoras;
  onChange: (val: RangoHoras) => void;
  error?: string;
}> = ({ label, value, onChange, error }) => (
  <div className="rep-field">
    <span className="rep-label">{label}</span>
    <div className="rep-range-pair">
      <select
        aria-label="Desde hora"
        value={value.desde}
        onChange={(e) => onChange({ ...value, desde: e.target.value })}
        className="rep-ctrl"
      >
        <option value="">Desde hora</option>
        {OPCIONES_HORAS.map((h) => (
          <option key={h.value} value={h.value}>
            {h.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Hasta hora"
        value={value.hasta}
        onChange={(e) => onChange({ ...value, hasta: e.target.value })}
        className={`rep-ctrl${error ? ' rep-ctrl-error' : ''}`}
      >
        <option value="">Hasta hora</option>
        {OPCIONES_HORAS.map((h) => (
          <option key={h.value} value={h.value}>
            {h.label}
          </option>
        ))}
      </select>
    </div>
    {error && (
      <p role="alert" className="rep-field-error">
        <AlertCircle size={13} aria-hidden="true" />
        <span>{error}</span>
      </p>
    )}
  </div>
);

export const OpcionesPdfMenu: React.FC<{
  opciones: OpcionesPdf;
  onChange: (next: OpcionesPdf) => void;
}> = ({ opciones, onChange }) => {
  const [open, setOpen] = useState(false);

  const toggleSeccion = (
    key: 'incluirIndicadores' | 'incluirGrafica' | 'incluirDesglose' | 'incluirDetalle',
  ) => {
    const next = { ...opciones, [key]: !opciones[key] };
    const activas = [
      next.incluirIndicadores,
      next.incluirGrafica,
      next.incluirDesglose,
      next.incluirDetalle,
    ].filter(Boolean).length;
    if (activas === 0) return;
    onChange(next);
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="rep-btn rep-btn-outline"
      >
        <Sliders size={15} aria-hidden="true" />
        <span>Opciones de exportación</span>
      </button>

      {open && (
        <PosDialog
          titleId="rep-export-options-title"
          title="Opciones de exportación"
          description="Personaliza el contenido, diseño de página y notas antes de descargar en PDF o Excel."
          className="rep-export-dialog"
          onClose={() => setOpen(false)}
        >
          <div className="rep-export-dialog-body">
            <section className="rep-filter-box rep-stack">
              <h4 className="rep-export-group-title">General (PDF y Excel)</h4>
              <label className="rep-field">
                <span className="rep-label">Título personalizado (opcional)</span>
                <input
                  type="text"
                  value={opciones.tituloPersonalizado}
                  onChange={(e) => onChange({ ...opciones, tituloPersonalizado: e.target.value })}
                  placeholder="Por defecto: Reporte de…"
                  className="rep-ctrl"
                />
              </label>

              <label className="rep-field">
                <span className="rep-label">Notas ({opciones.notas.length}/300)</span>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={opciones.notas}
                  onChange={(e) => onChange({ ...opciones, notas: e.target.value.slice(0, 300) })}
                  placeholder="Observaciones impresas bajo el encabezado del documento…"
                  className="rep-ctrl"
                />
              </label>

              <div className="rep-field">
                <span className="rep-label">Secciones incluidas (mínimo 1)</span>
                <div className="rep-toggle-pills">
                  {(
                    [
                      ['incluirIndicadores', 'Indicadores'],
                      ['incluirGrafica', 'Gráficas'],
                      ['incluirDesglose', 'Desglose'],
                      ['incluirDetalle', 'Tabla detalle'],
                    ] as const
                  ).map(([k, lbl]) => {
                    const active = opciones[k];
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSeccion(k)}
                        className={`rep-toggle-pill${active ? ' active' : ''}`}
                      >
                        {active && <Check size={13} aria-hidden="true" />}
                        <span>{lbl}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <div className="rep-export-two-cols">
              <section className="rep-filter-box rep-stack">
                <h4 className="rep-export-group-title">Formato PDF</h4>
                <label className="rep-field">
                  <span className="rep-label">Tamaño de papel</span>
                  <select
                    value={opciones.tamanoPapel}
                    onChange={(e) =>
                      onChange({ ...opciones, tamanoPapel: e.target.value as 'letter' | 'legal' })
                    }
                    className="rep-ctrl"
                  >
                    <option value="letter">Carta</option>
                    <option value="legal">Oficio</option>
                  </select>
                </label>
                <label className="rep-field">
                  <span className="rep-label">Orientación</span>
                  <select
                    value={opciones.orientacion}
                    onChange={(e) =>
                      onChange({
                        ...opciones,
                        orientacion: e.target.value as 'auto' | 'portrait' | 'landscape',
                      })
                    }
                    className="rep-ctrl"
                  >
                    <option value="auto">Automática (Vertical)</option>
                    <option value="portrait">Vertical</option>
                    <option value="landscape">Horizontal</option>
                  </select>
                </label>
              </section>

              <section className="rep-filter-box rep-stack">
                <h4 className="rep-export-group-title">Formato Excel (.xlsx)</h4>
                <div className="rep-toggle-pills rep-toggle-pills-col">
                  <button
                    type="button"
                    aria-pressed={opciones.incluirHojaFiltros}
                    onClick={() =>
                      onChange({ ...opciones, incluirHojaFiltros: !opciones.incluirHojaFiltros })
                    }
                    className={`rep-toggle-pill${opciones.incluirHojaFiltros ? ' active' : ''}`}
                  >
                    {opciones.incluirHojaFiltros && <Check size={13} aria-hidden="true" />}
                    <span>Incluir hoja de filtros aplicados</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={opciones.incluirGraficaExcel}
                    onClick={() =>
                      onChange({ ...opciones, incluirGraficaExcel: !opciones.incluirGraficaExcel })
                    }
                    className={`rep-toggle-pill${opciones.incluirGraficaExcel ? ' active' : ''}`}
                  >
                    {opciones.incluirGraficaExcel && <Check size={13} aria-hidden="true" />}
                    <span>Incluir gráfica como imagen</span>
                  </button>
                </div>
              </section>
            </div>

            <div className="rep-export-dialog-footer">
              <button
                type="button"
                className="rep-btn rep-btn-outline"
                onClick={() => onChange(OPCIONES_PDF_DEFAULT)}
              >
                Restablecer
              </button>
              <button
                type="button"
                className="rep-btn rep-btn-primary"
                onClick={() => setOpen(false)}
              >
                Aplicar y cerrar
              </button>
            </div>
          </div>
        </PosDialog>
      )}
    </>
  );
};

export const ColumnasSelectorMenu: React.FC<{
  columnas: Array<{ id: string; header: string }>;
  seleccionadas: string[];
  onChange: (ids: string[]) => void;
}> = ({ columnas, seleccionadas, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useClickOutside(ref, () => setOpen(false), open);

  const toggle = (colId: string) => {
    if (seleccionadas.includes(colId)) {
      if (seleccionadas.length <= 1) return;
      onChange(seleccionadas.filter((c) => c !== colId));
    } else {
      onChange([...seleccionadas, colId]);
    }
  };

  return (
    <div ref={ref} className="rep-dropdown-wrap">
      <label htmlFor={id} className="rep-label">
        Columnas
      </label>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="rep-ctrl rep-dropdown-trigger"
      >
        <span className="rep-inline-icon">
          <Columns size={14} aria-hidden="true" />
          <span>
            {seleccionadas.length} / {columnas.length}
          </span>
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open && (
        <div className="rep-popover rep-popover-right">
          <div className="rep-popover-list">
            {columnas.map((c) => {
              const checked = seleccionadas.includes(c.id);
              return (
                <label key={c.id} className="rep-check-item">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={checked && seleccionadas.length <= 1}
                    onChange={() => toggle(c.id)}
                  />
                  <span className="rep-truncate">{c.header}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
