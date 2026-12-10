import { useEffect, useState } from 'react';
import { ApiError } from '../../../../shared/api/client';
import {
  formatStoreAdminError,
  getAdminStore,
  patchAdminStorePause,
  putAdminStoreHours,
  type AdminStoreHour,
  type AdminStoreSettings,
} from './storeAdminApi';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_LABELS: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  0: 'Domingo',
};
const TIME = /^(?:([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/;

function localDate(value: string): string {
  return new Date(value).toLocaleString('es-MX', {
    timeZone: 'America/Tijuana',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function AdminStorePage() {
  const [settings, setSettings] = useState<AdminStoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getAdminStore(controller.signal)
      .then((value) => { if (!controller.signal.aborted) setSettings(value); })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(formatStoreAdminError(failure)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  function updateDay(dayOfWeek: number, patch: Partial<AdminStoreHour>): void {
    setSettings((current) => current === null ? current : {
      ...current,
      hours: current.hours.map((hour) => hour.dayOfWeek === dayOfWeek ? { ...hour, ...patch } : hour),
    });
    setNotice(null);
  }

  async function saveHours(): Promise<void> {
    if (settings === null || busy) return;
    if (settings.hours.some((hour) => !TIME.test(hour.opensAt) || !TIME.test(hour.closesAt)
      || hour.opensAt === '24:00'
      || (hour.isOpen && hour.opensAt === hour.closesAt))) {
      setError('Revisa las horas: usa HH:mm, cierre 24:00 y apertura distinta del cierre.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await putAdminStoreHours(settings.hours);
      setNotice('Horario guardado. Los pedidos nuevos ya respetan estas horas.');
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 400
        ? 'El horario no es válido. Revisa los siete días.'
        : formatStoreAdminError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function togglePause(next: boolean): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await patchAdminStorePause(next, reason.trim() || undefined);
      setSettings((current) => current === null ? current : {
        ...current,
        isPaused: next,
        pausedAt: next ? new Date().toISOString() : null,
      });
      setNotice(next
        ? 'Pedidos pausados. No se aceptan órdenes nuevas; las existentes conservan su plazo.'
        : 'Pedidos reanudados.');
    } catch (failure) {
      setError(formatStoreAdminError(failure));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">Cargando horario de pedidos…</p>;
  if (error !== null && settings === null) {
    return <div className="auth-card" role="alert"><p>{error}</p></div>;
  }
  if (settings === null) return null;

  return <section className="admin-store" aria-labelledby="admin-store-title">
    <div className="admin-store-heading">
      <div>
        <h2 id="admin-store-title">Horario de pedidos</h2>
        <p>Define cuándo se aceptan pedidos. La hora local es America/Tijuana y el aviso aparece 30 minutos antes del cierre.</p>
      </div>
      <span className={settings.isPaused ? 'admin-store-state admin-store-state-paused' : 'admin-store-state'}>
        {settings.isPaused ? 'Pedidos pausados' : 'Pedidos activos'}
      </span>
    </div>

    {error !== null && <p role="alert">{error}</p>}
    {notice !== null && <p role="status">{notice}</p>}

    <section className="admin-store-pause" aria-labelledby="admin-store-pause-title">
      <div>
        <h3 id="admin-store-pause-title">Cierre extraordinario</h3>
        <p>La pausa bloquea pedidos de inmediato, sin aviso previo. No cancela ni cobra órdenes ya creadas.</p>
        {settings.pausedAt !== null && <p className="field-hint">Pausado desde {localDate(settings.pausedAt)}.</p>}
      </div>
      <div className="admin-store-pause-actions">
        {!settings.isPaused && (
          <label>
            Motivo (opcional)
            <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Cierre por mantenimiento" />
          </label>
        )}
        <button type="button" disabled={busy} onClick={() => { void togglePause(!settings.isPaused); }}>
          {settings.isPaused ? 'Reanudar pedidos' : 'Pausar pedidos'}
        </button>
      </div>
    </section>

    <div className="admin-store-hours-wrap">
      <table className="admin-store-hours">
        <caption>Horario semanal</caption>
        <thead>
          <tr><th scope="col">Día</th><th scope="col">Abre</th><th scope="col">Cierra</th><th scope="col">Pedidos</th></tr>
        </thead>
        <tbody>
          {DAY_ORDER.map((day) => {
            const hour = settings.hours.find((candidate) => candidate.dayOfWeek === day);
            if (hour === undefined) return null;
            return <tr key={day}>
              <th scope="row">{DAY_LABELS[day]}</th>
              <td><input aria-label={`Hora de apertura del ${DAY_LABELS[day].toLowerCase()}`} value={hour.opensAt} inputMode="numeric" placeholder="08:00" disabled={!hour.isOpen || busy} onChange={(event) => updateDay(day, { opensAt: event.target.value })} /></td>
              <td><input aria-label={`Hora de cierre del ${DAY_LABELS[day].toLowerCase()}`} value={hour.closesAt} inputMode="numeric" placeholder="22:00" disabled={!hour.isOpen || busy} onChange={(event) => updateDay(day, { closesAt: event.target.value })} /></td>
              <td><label className="admin-store-toggle"><input type="checkbox" checked={hour.isOpen} disabled={busy} onChange={(event) => updateDay(day, { isOpen: event.target.checked })} /> Abierto</label></td>
            </tr>;
          })}
        </tbody>
      </table>
      <p className="field-hint">Un cierre menor que la apertura significa que el turno termina al día siguiente. Usa 24:00 para cerrar al final del día.</p>
      <button type="button" disabled={busy} onClick={() => { void saveHours(); }}>Guardar horario</button>
    </div>
  </section>;
}
