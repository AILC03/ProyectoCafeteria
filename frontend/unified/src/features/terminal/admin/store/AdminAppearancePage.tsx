import { useEffect, useState } from 'react';
import { ApiError } from '../../../../shared/api/client';
import {
  APPEARANCE_DEFAULTS,
  deriveAccessibleAccent,
  normalizeHex,
  validateAppearance,
  type AppearancePair,
  type AppearanceTheme,
} from '../../../../shared/theme/theme';
import {
  formatStoreAdminError,
  getAdminAppearance,
  putAdminAppearance,
} from './storeAdminApi';

type AppKey = 'client' | 'terminal';
const APP_LABEL: Record<AppKey, string> = { client: 'Cliente', terminal: 'Terminal' };
const FIELDS: Array<{ key: keyof AppearancePair; label: string; help: string }> = [
  { key: 'brand', label: 'Marca', help: 'Cabecera, identidad y textos de marca.' },
  { key: 'accent', label: 'Acento', help: 'Acciones principales, foco y selección.' },
];

function clone(theme: AppearanceTheme): AppearanceTheme {
  return {
    client: { ...theme.client },
    terminal: { ...theme.terminal },
  };
}

function Preview({ app, pair }: { app: AppKey; pair: AppearancePair }) {
  const strong = deriveAccessibleAccent(pair.accent);
  return <div className={`appearance-preview appearance-preview-${app}`} aria-label={`Vista previa de ${APP_LABEL[app]}`}>
    <div className="appearance-preview-header" style={{ background: pair.brand }}>
      <span>{APP_LABEL[app]}</span>
      <span className="appearance-preview-dot" style={{ background: pair.accent }} />
    </div>
    <div className="appearance-preview-body">
      <p>Así se verá la identidad principal.</p>
      <button type="button" disabled style={{ background: strong }}>Acción principal</button>
      <span className="appearance-preview-focus" style={{ outlineColor: strong }}>Foco</span>
    </div>
  </div>;
}

export function AdminAppearancePage() {
  const [colors, setColors] = useState<AppearanceTheme | null>(null);
  const [defaults, setDefaults] = useState<AppearanceTheme>(APPEARANCE_DEFAULTS);
  const [draft, setDraft] = useState<AppearanceTheme>(APPEARANCE_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getAdminAppearance(controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setColors(clone(value.colors));
        setDefaults(clone(value.defaults));
        setDraft(clone(value.colors));
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(formatStoreAdminError(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const validation = validateAppearance(draft);
  const invalid = validation.errors.length > 0;

  function update(app: AppKey, field: keyof AppearancePair, value: string): void {
    setDraft((current) => ({
      ...current,
      [app]: { ...current[app], [field]: value.toUpperCase() },
    }));
    setNotice(null);
  }

  async function save(next: AppearanceTheme, message: string): Promise<void> {
    if (busy) return;
    const checked = validateAppearance(next);
    if (checked.errors.length > 0) {
      setError(checked.errors.join(' '));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await putAdminAppearance(checked.theme);
      setColors(clone(saved));
      setDraft(clone(saved));
      setNotice(message);
    } catch (reason) {
      setError(reason instanceof ApiError && reason.code === 'APPEARANCE_CONTRAST'
        ? 'La combinación no cumple contraste. Ajusta los colores para continuar.'
        : formatStoreAdminError(reason));
    } finally {
      setBusy(false);
    }
  }

  function restore(app: AppKey): void {
    const next = clone(draft);
    next[app] = { ...defaults[app] };
    setDraft(next);
    void save(next, `Colores originales de ${APP_LABEL[app]} restaurados.`);
  }

  if (loading) return <p role="status">Cargando apariencia…</p>;
  if (colors === null) {
    return <div className="auth-card" role="alert"><p>{error ?? 'No fue posible cargar la apariencia.'}</p></div>;
  }

  return <section className="admin-appearance" aria-labelledby="admin-appearance-title">
    <div className="admin-store-heading">
      <div>
        <h2 id="admin-appearance-title">Apariencia</h2>
        <p>Personaliza la marca y el acento de Cliente y Terminal. Los fondos, textos y estados no cambian.</p>
      </div>
      <span className="admin-store-state">Global</span>
    </div>

    {error !== null && <p role="alert">{error}</p>}
    {notice !== null && <p role="status">{notice}</p>}

    {(['client', 'terminal'] as const).map((app) => <section key={app} className="appearance-panel" aria-labelledby={`appearance-${app}`}>
      <div className="appearance-panel-heading">
        <h3 id={`appearance-${app}`}>{APP_LABEL[app]}</h3>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => restore(app)}>
          Restaurar originales
        </button>
      </div>
      <div className="appearance-fields">
        {FIELDS.map((field) => {
          const value = draft[app][field.key];
          return <div className="appearance-field" key={field.key}>
            <label htmlFor={`${app}-${field.key}`}>{field.label}</label>
            <div className="appearance-inputs">
              <input
                id={`${app}-${field.key}-picker`}
                type="color"
                aria-label={`${field.label} de ${APP_LABEL[app]}`}
                value={normalizeHex(value) ?? '#000000'}
                onChange={(event) => update(app, field.key, event.target.value)}
              />
              <input
                id={`${app}-${field.key}`}
                aria-label={`HEX de ${field.label.toLowerCase()} de ${APP_LABEL[app]}`}
                value={value}
                maxLength={7}
                spellCheck={false}
                onChange={(event) => update(app, field.key, event.target.value)}
              />
            </div>
            <p className="field-hint">{field.help}</p>
          </div>;
        })}
      </div>
      <Preview app={app} pair={draft[app]} />
    </section>)}

    {invalid && <div role="alert" className="appearance-errors">
      {validation.errors.map((message) => <p key={message}>{message}</p>)}
    </div>}
    <div className="appearance-save">
      <button type="button" disabled={busy || invalid} onClick={() => { void save(draft, 'Apariencia guardada. Los cambios ya se aplican a las sesiones abiertas.'); }}>
        Guardar apariencia
      </button>
    </div>
  </section>;
}
