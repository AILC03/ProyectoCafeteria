import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../../../shared/api/client';
import { PosDialog } from '../../pos/PosDialog';
import {
  createPreparationArea,
  deletePreparationArea,
  listPreparationAreas,
  updatePreparationArea,
  UnverifiablePreparationAreaError,
  type PreparationArea,
} from './preparationAreasApi';

function errorText(error: unknown): string {
  if (error instanceof UnverifiablePreparationAreaError) return 'La respuesta no se puede verificar; no se mostró ningún cambio.';
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Solo administración puede modificar áreas de preparación.';
    if (error.status === 409) return 'La operación entra en conflicto con categorías, preparaciones pendientes o la última área habilitada.';
    if (error.status === 400) return 'Revisa el nombre y los datos del área.';
    if (error.status === 404) return 'El área ya no existe.';
    if (error.status === 401) return 'Tu sesión venció. Vuelve a acceder.';
  }
  return 'No fue posible completar la operación.';
}

export function AdminPreparationAreasPage() {
  const [areas, setAreas] = useState<PreparationArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PreparationArea | null>(null);
  const [name, setName] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listPreparationAreas(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setAreas(result); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(errorText(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  function openForm(area: PreparationArea | null): void {
    setEditing(area);
    setName(area?.name ?? '');
    setError(null);
    setOpen(true);
  }

  function closeForm(): void {
    if (busy) return;
    setOpen(false);
    setEditing(null);
    setName('');
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy || name.trim() === '') return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = editing === null
        ? await createPreparationArea({ name: name.trim() })
        : await updatePreparationArea(editing.id, { name: name.trim() });
      setNotice(editing === null ? `${saved.name} creada.` : `${saved.name} actualizada.`);
      setOpen(false);
      setEditing(null);
      setName('');
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(area: PreparationArea): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await updatePreparationArea(area.id, { isActive: !area.isActive });
      setNotice(`${saved.name} ${saved.isActive ? 'habilitada' : 'deshabilitada'}.`);
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  async function remove(area: PreparationArea): Promise<void> {
    if (busy || !window.confirm(`¿Eliminar permanentemente ${area.name}?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deletePreparationArea(area.id);
      setNotice(`${area.name} eliminada.`);
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel" aria-labelledby="preparation-areas-title">
      <h2 id="preparation-areas-title">Áreas de Preparación</h2>
      <p>Las categorías sin área se consideran de entrega inmediata y no generan preparación.</p>
      <button type="button" className="admin-add-product" disabled={busy || loading} onClick={() => openForm(null)}>
        Añadir área
      </button>
      <button type="button" disabled={busy || loading} onClick={() => setRefresh((value) => value + 1)}>
        Actualizar lista
      </button>
      {loading && <p role="status">Consultando áreas…</p>}
      {error !== null && <p role="alert">{error}</p>}
      {notice !== null && <p role="status">{notice}</p>}
      {!loading && areas.length === 0 && <p role="status">No hay áreas de preparación.</p>}
      <ul className="admin-list">
        {areas.map((area) => (
          <li key={area.id}>
            <strong>{area.name}</strong>
            <span className={`admin-product-state${area.isActive ? '' : ' admin-product-state-soldout'}`}>
              {area.isActive ? 'Habilitada' : 'Deshabilitada'}
            </span>
            <span>{area.categoryCount} categoría(s)</span>
            <button type="button" disabled={busy} onClick={() => openForm(area)}>Editar</button>
            <button type="button" disabled={busy} onClick={() => { void toggle(area); }}>
              {area.isActive ? 'Deshabilitar' : 'Habilitar'}
            </button>
            <button type="button" disabled={busy} onClick={() => { void remove(area); }}>Eliminar</button>
          </li>
        ))}
      </ul>
      {open && (
        <PosDialog
          titleId="preparation-area-form-title"
          title={editing === null ? 'Añadir área' : `Editar ${editing.name}`}
          description="El nombre debe ser único. Las categorías se asignan desde el formulario de cada categoría."
          className="admin-options-dialog admin-product-dialog"
          onClose={closeForm}
          hideClose={busy}
          dismissible={!busy}
        >
          <div className="admin-options-dialog-content">
            <form className="admin-form admin-product-form" onSubmit={(event) => { void save(event); }}>
              <label>Nombre
                <input
                  ref={(node) => { if (editing === null && node) node.focus(); }}
                  value={name}
                  maxLength={120}
                  required
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <p className="field-hint">
                {editing?.isActive === false ? 'Esta área está deshabilitada.' : 'El área se crea habilitada.'}
              </p>
              <div className="admin-product-dialog-footer">
                <button type="button" className="admin-product-btn-cancel" disabled={busy} onClick={closeForm}>Cancelar</button>
                <button type="submit" className="admin-product-btn-submit" disabled={busy || name.trim() === ''}>
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </PosDialog>
      )}
    </section>
  );
}
