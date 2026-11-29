import { useEffect, useRef, useState } from 'react';
import { centsToPesosInput, parsePesosToCents } from '../../../shared/utils/money';
import { formatAdminError, formatAdminMutationError, isUncertainAdminMutation, writeAdmin,
  type AdminConfiguration, type AdminGroup, type AdminValue } from './adminApi';
import { listAllAdmin } from './adminReferences';

type Props = { value: AdminConfiguration; onChange: (value: AdminConfiguration) => void;
  onBlocked: (blocked: boolean) => void; onMutationBusy?: (busy: boolean) => void; onPendingDraft?: (pending: boolean) => void; disabled?: boolean };

export function ProductOptionsFields({ value, onChange, onBlocked, onMutationBusy, onPendingDraft, disabled = false }: Props) {
  const [groups, setGroups] = useState<AdminGroup[]>([]);
  const [values, setValues] = useState<AdminValue[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(() => value.groups[0]?.groupId ?? '');
  const [name, setName] = useState('');
  const [scope, setScope] = useState<'GLOBAL' | 'PER_PRODUCT'>('GLOBAL');
  const [newValue, setNewValue] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, string>>({});
  const lock = useRef(false);
  useEffect(() => { onMutationBusy?.(busy); }, [busy, onMutationBusy]);
  const pendingInlineDraft = name.trim() !== '' || Object.values(newValue).some((text) => text.trim() !== '')
    || Object.entries(prices).some(([id, text]) => !id.startsWith('new-') && parsePesosToCents(text) !== (values.find((option) => option.id === id)?.globalSurchargeCents ?? '0'));
  useEffect(() => { onPendingDraft?.(pendingInlineDraft); }, [pendingInlineDraft, onPendingDraft]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setFailed(false); setError(null);
    void Promise.all([listAllAdmin('option-groups', controller.signal, true), listAllAdmin('option-values', controller.signal, true)])
      .then(([allGroups, allValues]) => {
        if (controller.signal.aborted) return;
        setGroups(allGroups); setValues(allValues); setPrices({}); setUncertain(false);
      }).catch((reason: unknown) => {
        if (!controller.signal.aborted) { setFailed(true); setError(formatAdminError(reason)); }
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  const availableSelections = (group: AdminConfiguration['groups'][number]) => group.values.filter((chosen) =>
    values.some((option) => option.id === chosen.valueId && option.optionGroupId === group.groupId && option.deletedAt === null && option.isAvailable)).length;
  const invalidMinimum = !loading && value.groups.some((group) => group.minSelections > availableSelections(group));
  useEffect(() => { onBlocked(loading || failed || busy || uncertain || invalidMinimum); }, [loading, failed, busy, uncertain, invalidMinimum, onBlocked]);
  const blocked = disabled || loading || failed || busy || uncertain;
  function update(index: number, patch: Partial<AdminConfiguration['groups'][number]>) {
    onChange({ groups: value.groups.map((group, i) => i === index ? { ...group, ...patch } : group) });
  }
  async function create(groupId?: string) {
    const text = groupId === undefined ? name : newValue[groupId] ?? '';
    if (lock.current || blocked || text.trim() === '') return;
    lock.current = true; setBusy(true); setError(null);
    try {
      if (groupId === undefined) {
        const saved = await writeAdmin('option-groups', { name: text.trim(), pricingScope: scope });
        setGroups((current) => [...current, saved]); setSelected(saved.id); setName('');
      } else {
        const global = groups.find((group) => group.id === groupId)?.pricingScope === 'GLOBAL';
        const surcharge = global ? parsePesosToCents(prices[`new-${groupId}`] ?? '0') : null;
        if (global && surcharge === null) throw new TypeError('El recargo debe expresarse en pesos con hasta dos decimales.');
        const saved = await writeAdmin('option-values', { name: text.trim(), isAvailable: true, globalSurchargeCents: surcharge }, undefined, groupId);
        setValues((current) => [...current, saved]); setNewValue((current) => ({ ...current, [groupId]: '' }));
        onChange({ groups: value.groups.map((group) => group.groupId === groupId ? { ...group, values: [...group.values, global ? { valueId: saved.id } : { valueId: saved.id, surchargeOverrideCents: '0' }] } : group) });
      }
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally { lock.current = false; setBusy(false); }
  }
  async function saveGlobal(option: AdminValue) {
    if (lock.current || blocked) return;
    const cents = parsePesosToCents(prices[option.id] ?? centsToPesosInput(option.globalSurchargeCents ?? '0'));
    if (cents === null) { setError('El recargo debe expresarse en pesos con hasta dos decimales.'); return; }
    lock.current = true; setBusy(true); setError(null);
    try {
      const saved = await writeAdmin('option-values', { globalSurchargeCents: cents }, option.id);
      setValues((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="admin-form admin-product-options" aria-label="Opciones del producto">
    <h4>Grupos y valores</h4>
    {loading && <p role="status">Cargando grupos y valores…</p>}
    {error !== null && <p role="alert">{error}</p>}
    {(failed || uncertain) && <button type="button" disabled={loading || busy || disabled} onClick={() => setRefresh((current) => current + 1)}>Consultar grupos y valores antes de continuar</button>}
    <fieldset disabled={blocked}>
      <label>Grupo de opciones<select value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Selecciona un grupo</option>
        {groups.filter((group) => group.deletedAt === null).map((group) => <option key={group.id} value={group.id}>
          {group.name}{value.groups.some((item) => item.groupId === group.id) ? ' · ya asociado' : ''}
        </option>)}
        <option value="__new__">Registrar grupo…</option>
      </select></label>
      {selected !== '' && selected !== '__new__' && value.groups.some((item) => item.groupId === selected) && <p className="field-hint">
        Este grupo ya está asociado al producto. Edita sus valores y límites abajo.
      </p>}
      {selected === '__new__' ? <section className="admin-quick-create">
        <h4>Nuevo grupo de opciones</h4><label>Nombre del grupo<input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} /></label>
        <label>Tipo de recargo<select value={scope} onChange={(event) => setScope(event.target.value === 'PER_PRODUCT' ? 'PER_PRODUCT' : 'GLOBAL')}><option value="GLOBAL">Igual en todos los productos</option><option value="PER_PRODUCT">Por producto</option></select></label>
        <div className="admin-inline-actions">
          <button type="button" disabled={name.trim() === ''} onClick={() => { void create(); }}>{busy ? 'Creando…' : 'Crear grupo'}</button>
          <button type="button" className="secondary-button" onClick={() => { setSelected(''); setName(''); }}>Cancelar</button>
        </div>
      </section> : value.groups.some((item) => item.groupId === selected)
        ? <button type="button" disabled>Grupo ya asociado</button>
        : <button type="button" disabled={selected === '' || value.groups.length >= 50} onClick={() => {
          onChange({ groups: [...value.groups, { groupId: selected, minSelections: 0, maxSelections: 1, values: [] }] });
        }}>Agregar grupo</button>}
      {value.groups.map((group, index) => {
        const reference = groups.find((item) => item.id === group.groupId);
        const options = values.filter((item) => item.optionGroupId === group.groupId);
        const ids = [...new Set([...options.filter((item) => item.deletedAt === null).map((item) => item.id), ...group.values.map((item) => item.valueId)])];
        return <fieldset key={group.groupId}><legend>{reference?.name ?? `Grupo ID ${group.groupId}`}</legend>
          {(reference === undefined || reference.deletedAt !== null) && <p role="alert">Grupo no disponible. Se conserva hasta que lo retires explícitamente.</p>}
          <label>Mínimo de selecciones<input type="number" min={0} max={Math.min(group.maxSelections, availableSelections(group))} required value={group.minSelections} onChange={(event) => update(index, { minSelections: Number(event.target.value) })} /></label>
          {!loading && group.minSelections > availableSelections(group) && <p role="alert">El mínimo requiere {group.minSelections} valores seleccionados disponibles; hay {availableSelections(group)}. Selecciona valores disponibles o reduce el mínimo antes de guardar.</p>}
          <label>Máximo de selecciones<input type="number" min={group.minSelections} max={Math.min(100, group.values.length)} required value={group.maxSelections} onChange={(event) => update(index, { maxSelections: Number(event.target.value) })} /></label>
          {ids.map((id) => {
            const option = options.find((item) => item.id === id);
            const chosen = group.values.find((item) => item.valueId === id);
            return <div key={id} className="admin-quick-create">
              <label><input type="checkbox" checked={chosen !== undefined} disabled={chosen === undefined && group.values.length >= 100} onChange={(event) => update(index, { values: event.target.checked ? [...group.values, reference?.pricingScope === 'PER_PRODUCT' ? { valueId: id, surchargeOverrideCents: '0' } : { valueId: id }] : group.values.filter((item) => item.valueId !== id) })} />{option?.name ?? `Valor ID ${id}`}</label>
              {(option === undefined || option.deletedAt !== null) && <p>Referencia no disponible; desmarca para retirarla explícitamente.</p>}
              {option !== undefined && !option.isAvailable && <p>Valor agotado</p>}
              {chosen !== undefined && (reference?.pricingScope !== 'GLOBAL' || chosen.surchargeOverrideCents != null) && <label>Recargo en pesos para {option?.name ?? id}
                <input type="text" inputMode="decimal" required={reference?.pricingScope === 'PER_PRODUCT'} defaultValue={chosen.surchargeOverrideCents == null ? '' : centsToPesosInput(chosen.surchargeOverrideCents)}
                  onChange={(event) => {
                    const text = event.target.value;
                    const cents = text.trim() === '' ? null : parsePesosToCents(text);
                    event.target.setCustomValidity(text.trim() !== '' && cents === null ? 'Usa pesos con hasta dos decimales.' : '');
                    if (text.trim() === '' || cents !== null) update(index, { values: group.values.map((item) => item.valueId === id ? { ...item, surchargeOverrideCents: cents } : item) });
                  }} />
                <span className="field-hint">{reference?.pricingScope === 'PER_PRODUCT' ? 'Recargo específico del producto; escribe 0 si no hay recargo.' : 'Override existente conservado. Vacía este campo para heredar el recargo global.'}</span>
              </label>}
              {chosen !== undefined && reference?.pricingScope === 'GLOBAL' && option !== undefined && option.deletedAt === null && <>
                <label>Recargo global en pesos de {option.name}<input type="text" inputMode="decimal" value={prices[id] ?? centsToPesosInput(option.globalSurchargeCents ?? '0')} onChange={(event) => setPrices((current) => ({ ...current, [id]: event.target.value }))} /></label>
                <p className="field-hint">Guardar este recargo modifica el valor en todos los productos, por separado de la configuración.</p>
                <button type="button" onClick={() => { void saveGlobal(option); }}>Guardar recargo de {option.name}</button>
              </>}
            </div>;
          })}
          {reference !== undefined && reference.deletedAt === null && <div className="admin-quick-create"><label>Nombre del nuevo valor para {reference.name}<input maxLength={120} value={newValue[group.groupId] ?? ''} onChange={(event) => setNewValue((current) => ({ ...current, [group.groupId]: event.target.value }))} /></label>
            {reference.pricingScope === 'GLOBAL' && <label>Recargo global del nuevo valor en pesos<input type="text" inputMode="decimal" value={prices[`new-${group.groupId}`] ?? '0'} onChange={(event) => setPrices((current) => ({ ...current, [`new-${group.groupId}`]: event.target.value }))} /></label>}
            <div className="admin-inline-actions"><button type="button" disabled={(newValue[group.groupId] ?? '').trim() === '' || group.values.length >= 100} onClick={() => { void create(group.groupId); }}>{busy ? 'Creando…' : 'Crear valor'}</button></div></div>}
          <button type="button" onClick={() => {
            const remaining = value.groups.filter((_, i) => i !== index);
            onChange({ groups: remaining });
            if (selected === group.groupId) setSelected(remaining[0]?.groupId ?? '');
          }}>Retirar grupo {reference?.name ?? group.groupId}</button>
        </fieldset>;
      })}
    </fieldset>
  </section>;
}
