import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Navigate, NavLink, useLocation } from 'react-router-dom';
import { centsToPesosInput, formatMxnCents, parsePesosToCents } from '../../../shared/utils/money';
import { clearAdminContext } from './navigation/adminSections';
import { ReportesPage } from './reports/ReportesPage';
import { AdminCategoriesPage } from './categories/AdminCategoriesPage';
import { AdminProductsPage } from './products/AdminProductsPage';
import { AdminCustomersPage } from './customers/AdminCustomersPage';
import { AdminOptionGroupsPage } from './options/AdminOptionGroupsPage';
import { AdminPreparationAreasPage } from './preparation-areas/AdminPreparationAreasPage';
import { SessionSettings } from './SessionSettings';
import { AdminStorePage } from './store/AdminStorePage';
import { AdminAppearancePage } from './store/AdminAppearancePage';
import { ProductOptionsFields } from './ProductOptionsFields';
import { listAllAdmin } from './adminReferences';
import { listPreparationAreas, type PreparationArea } from './preparation-areas/preparationAreasApi';
import { PosDialog } from '../pos/PosDialog';
import {
  deleteAdmin, formatAdminError, formatAdminMutationError, getConfiguration, isUncertainAdminMutation,
  listAdmin, putConfiguration, writeAdmin,
  type AdminCategory, type AdminConfiguration, type AdminEntity, type AdminGroup, type AdminKind, type AdminProduct,
} from './adminApi';

const LABELS: Record<AdminKind, string> = {
  categories: 'Categorías', products: 'Productos', 'option-groups': 'Grupos de opciones',
  'option-values': 'Valores de opciones', employees: 'Personal',
};
const FIELDS: Record<AdminKind, Array<{ key: string; label: string; type?: string; required?: boolean; hint?: string }>> = {
  categories: [
    { key: 'name', label: 'Nombre', required: true },
    { key: 'isActive', label: 'Activa', type: 'checkbox' },
    { key: 'preparationAreaId', label: 'Área de preparación', type: 'area' },
  ],
  products: [
    { key: 'name', label: 'Nombre', required: true },
    { key: 'categoryId', label: 'Categoría', type: 'category', required: true },
    { key: 'basePricePesos', label: 'Precio en pesos', type: 'price', required: true, hint: 'Ej. 65 o 65.50' },
    { key: 'description', label: 'Descripción' },
    { key: 'isAvailable', label: 'Disponible', type: 'checkbox' },
  ],
  'option-groups': [{ key: 'name', label: 'Nombre', required: true }],
  'option-values': [
    { key: 'name', label: 'Nombre', required: true },
    { key: 'globalSurchargePesos', label: 'Recargo en pesos (opcional)', type: 'price', hint: 'Se aplica igual a todos los productos' },
    { key: 'isAvailable', label: 'Disponible', type: 'checkbox' },
  ],
  employees: [
    { key: 'name', label: 'Nombre', required: true }, { key: 'username', label: 'Usuario', required: true },
    { key: 'password', label: 'Contraseña nueva', type: 'password', required: true },
    { key: 'role', label: 'Rol', type: 'role', required: true }, { key: 'isActive', label: 'Activo', type: 'checkbox' },
    { key: 'reason', label: 'Motivo de modificación', required: true },
  ],
};

const NEW_REFERENCE = '__new__';

function asForm(entity?: AdminEntity): Record<string, string | boolean> {
  if (entity === undefined) return { isActive: true, isAvailable: true, pricingScope: 'GLOBAL', role: 'CAJERO' };
  const form: Record<string, string | boolean> = {};
  for (const [key, value] of Object.entries(entity)) {
    if (value !== null && (typeof value === 'string' || typeof value === 'boolean')) form[key] = value;
  }
  if ('basePriceCents' in entity) {
    form.basePricePesos = centsToPesosInput(entity.basePriceCents);
    delete form.basePriceCents;
  }
  if ('globalSurchargeCents' in entity) {
    form.globalSurchargePesos = entity.globalSurchargeCents === null ? '' : centsToPesosInput(entity.globalSurchargeCents);
    delete form.globalSurchargeCents;
  }
  return form;
}

function entityLabel(kind: AdminKind, entity: AdminEntity): string {
  if (kind === 'employees' && 'username' in entity) return `${entity.name} (${entity.username})`;
  return entity.name;
}

function ConfigurationEditor({ product, pending, open, onClose }: { product: AdminProduct; pending?: AdminConfiguration; open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<AdminConfiguration | null>(null);
  const [fieldsBlocked, setFieldsBlocked] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [uncertain, setUncertain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inlineBusy, setInlineBusy] = useState(false);
  const [inlineDraft, setInlineDraft] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);
  const closeBlocked = useRef(false);
  closeBlocked.current = busy || inlineBusy;

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.getElementById('configuration-title')?.closest<HTMLElement>('[role="dialog"]');
    // Reopening may mount fields disabled while their references load. Focus
    // the shell explicitly rather than a descendant of a disabled fieldset.
    dialog?.focus();
    function keepFocusDuringWrite(event: KeyboardEvent): void {
      if (event.key === 'Tab' && closeBlocked.current) { event.preventDefault(); event.stopPropagation(); dialog?.focus(); }
    }
    document.addEventListener('keydown', keepFocusDuringWrite, true);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keepFocusDuringWrite, true); };
  }, [open]);

  function close(): void {
    // PosDialog's Escape listener captures its initial dismissible value;
    // the updated callback/ref remains authoritative throughout each write.
    if (closeBlocked.current || saving.current) return;
    if ((dirty || inlineDraft) && !window.confirm('¿Cerrar las opciones? Los cambios sin guardar no se enviarán al servidor.')) return;
    onClose();
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDraft(null);
    getConfiguration(product.id, controller.signal)
      .then((config) => { if (!controller.signal.aborted) { setDraft(refresh === 0 && pending !== undefined ? pending : config); setDirty(refresh === 0 && pending !== undefined); setUncertain(false); } })
      .catch((reason) => { if (!controller.signal.aborted) setError(formatAdminError(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [product.id, refresh, pending]);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving.current || busy || uncertain || fieldsBlocked || loading || draft === null || !event.currentTarget.checkValidity()) return;
    saving.current = true;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await putConfiguration(product.id, draft);
      setDirty(false);
      setNotice('Configuración guardada y verificada.');
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally { setBusy(false); saving.current = false; }
  }

  if (!open) return null;
  return <PosDialog titleId="configuration-title" title={`Opciones de ${product.name}`} className="admin-options-dialog" onClose={close} hideClose={busy || inlineBusy} dismissible={!busy && !inlineBusy}
    description="Selecciona los grupos y valores del producto. Guardar reemplaza su configuración completa.">
    <div className="admin-options-dialog-content">
    {loading && <p role="status">Cargando configuración…</p>}
    {error !== null && <p role="alert">{error}</p>}
    {notice !== null && <p role="status">{notice}</p>}
    {(uncertain || error !== null && draft === null) && <button type="button" disabled={loading || busy} onClick={() => setRefresh((value) => value + 1)}>Consultar configuración antes de continuar</button>}
    {!loading && draft !== null && <form onChangeCapture={() => setDirty(true)} onSubmit={(event) => { void save(event); }}>
      <ProductOptionsFields key={refresh} value={draft} onChange={(next) => { setDraft(next); setDirty(true); }} onBlocked={setFieldsBlocked} onMutationBusy={setInlineBusy} onPendingDraft={setInlineDraft} disabled={busy || uncertain} />
      <button type="submit" disabled={busy || uncertain || fieldsBlocked}>Guardar configuración</button>
    </form>}
    </div>
  </PosDialog>;
}

function Collection({ kind }: { kind: AdminKind }) {
  const [items, setItems] = useState<AdminEntity[]>([]);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [index, setIndex] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [editing, setEditing] = useState<AdminEntity | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string | boolean>>(asForm());
  const [groupId, setGroupId] = useState('');
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [preparationAreas, setPreparationAreas] = useState<PreparationArea[]>([]);
  const [groups, setGroups] = useState<AdminGroup[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [configuration, setConfiguration] = useState<AdminProduct | null>(null);
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const [pendingConfiguration, setPendingConfiguration] = useState<AdminConfiguration | undefined>();
  const [newOptions, setNewOptions] = useState<AdminConfiguration>({ groups: [] });
  const [optionsBlocked, setOptionsBlocked] = useState(true);
  const [optionsVersion, setOptionsVersion] = useState(0);
  const paging = useRef(false);
  const action = useRef(false);

  useEffect(() => {
    if (kind !== 'products' && kind !== 'option-values') return;
    const controller = new AbortController();
    setReferencesLoading(true);
    setQuickError(null);
    void Promise.all([
      listAllAdmin('categories', controller.signal),
      listAllAdmin('option-groups', controller.signal),
    ]).then(([categoryPage, groupPage]) => {
      if (controller.signal.aborted) return;
      setCategories(categoryPage);
      setGroups(groupPage);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setQuickError(formatAdminError(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setReferencesLoading(false);
    });
    return () => controller.abort();
  }, [kind, refresh]);

  useEffect(() => {
    if (kind !== 'categories') return;
    const controller = new AbortController();
    listPreparationAreas(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setPreparationAreas(result); })
      .catch(() => { if (!controller.signal.aborted) setQuickError('No se pudieron consultar las áreas de preparación.'); });
    return () => controller.abort();
  }, [kind, refresh]);

  const groupName = useMemo(() => new Map(groups.map((group) => [group.id, group.name])), [groups]);
  const orderedItems = useMemo(() => kind === 'option-values'
    ? [...items].sort((a, b) => {
        const left = 'optionGroupId' in a ? a.optionGroupId : '';
        const right = 'optionGroupId' in b ? b.optionGroupId : '';
        return left.localeCompare(right) || a.name.localeCompare(b.name);
      })
    : items, [items, kind]);

  useEffect(() => {
    const controller = new AbortController();
    paging.current = false;
    setLoading(true);
    setError(null);
    setItems([]);
    listAdmin(kind, cursors[index] ?? undefined, includeDeleted, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setItems(result.items); setNextCursor(result.nextCursor); setUncertain(false); } })
      .catch((reason) => { if (!controller.signal.aborted) setError(formatAdminError(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [kind, index, includeDeleted, refresh]);

  function reload(): void {
    if (paging.current || loading) return;
    paging.current = true;
    if (uncertain) { setCursors([null]); setIndex(0); }
    setRefresh((value) => value + 1);
  }

  function changePage(next: boolean): void {
    if (paging.current || loading || (next ? nextCursor === null : index === 0)) return;
    paging.current = true;
    if (next && nextCursor !== null) {
      setCursors((previous) => [...previous.slice(0, index + 1), nextCursor]);
      setIndex((value) => value + 1);
    } else setIndex((value) => value - 1);
  }

  function edit(entity: AdminEntity | null): void {
    setEditing(entity);
    setForm(asForm(entity ?? undefined));
    setQuickName('');
    setQuickError(null);
    if (entity === null || !('optionGroupId' in entity)) setGroupId('');
    if (!uncertain) setActionError(null);
  }

  function resetAfterMutation(): void {
    setCursors([null]);
    setIndex(0);
    setRefresh((value) => value + 1);
  }

  function openForm(entity: AdminEntity | null): void {
    edit(entity);
    setFormOpen(true);
  }

  function closeForm(): void {
    if (busy || quickBusy) return;
    setFormOpen(false);
    edit(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (action.current || uncertain || loading || quickBusy || (kind === 'products' && editing === null && optionsBlocked) || !event.currentTarget.checkValidity()) return;
    action.current = true;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    const input: Record<string, unknown> = {};
    for (const field of FIELDS[kind]) {
      if (editing !== null && ['password', 'username'].includes(field.key)) continue;
      if (editing === null && field.key === 'reason') continue;
      if (kind === 'employees' && editing === null && field.key === 'isActive') continue;
      if (kind === 'employees' && editing !== null && field.key === 'role' && form.role === 'GERENTE') continue;
      const value = form[field.key];
      if (field.type === 'checkbox') input[field.key] = value === true;
      else if (field.key === 'password' && typeof value === 'string') input[field.key] = value;
      else if (field.type === 'price') {
        if (typeof value === 'string' && value.trim() !== '') {
          const cents = parsePesosToCents(value);
          if (cents === null) {
            setActionError('El precio debe expresarse en pesos, con hasta dos decimales.');
            setBusy(false);
            action.current = false;
            return;
          }
          input[field.key === 'basePricePesos' ? 'basePriceCents' : 'globalSurchargeCents'] = cents;
        } else if (field.key === 'globalSurchargePesos') input.globalSurchargeCents = null;
      }
      else if (typeof value === 'string' && value.trim() !== '') input[field.key] = value.trim();
      else if (field.key === 'description') input[field.key] = null;
    }
    if (kind === 'option-values' && editing === null && (groupId === '' || groupId === NEW_REFERENCE)) {
      setActionError('Selecciona o registra un grupo de opciones.');
      setBusy(false);
      action.current = false;
      return;
    }
    if (kind === 'products' && (typeof form.categoryId !== 'string' || form.categoryId === '' || form.categoryId === NEW_REFERENCE)) {
      setActionError('Selecciona o registra una categoría.');
      setBusy(false);
      action.current = false;
      return;
    }
    if (kind === 'option-groups' && editing === null) input.pricingScope = 'GLOBAL';
    if (editing !== null) {
      for (const key of Object.keys(input)) {
        if (key !== 'reason' && input[key] === (editing as unknown as Record<string, unknown>)[key]) delete input[key];
      }
    }
    try {
      const saved = await writeAdmin(kind, input, editing?.id, kind === 'option-values' && editing === null ? groupId : undefined);
      if (kind === 'products' && editing === null && 'basePriceCents' in saved) {
        // The POST is confirmed. Never repeat it if the separate configuration PUT fails.
        edit(saved);
        setFormOpen(false);
        setConfiguration(null);
        setConfigurationOpen(false);
        setPendingConfiguration(undefined);
        resetAfterMutation();
        try {
          if (newOptions.groups.length > 0) await putConfiguration(saved.id, newOptions);
          setNotice(`${saved.name} y sus opciones guardados en el servidor.`);
          setNewOptions({ groups: [] }); setOptionsVersion((current) => current + 1);
        } catch (reason) {
          setConfiguration(saved);
          // Read before any retry; an uncertain PUT may already have applied.
          setPendingConfiguration(isUncertainAdminMutation(reason) ? undefined : newOptions);
          setNotice(`${saved.name} creado. No vuelvas a registrarlo; pulsa Opciones para revisarlas.`);
          setActionError(formatAdminMutationError(reason));
        }
        return;
      }
      setNotice(`${saved.name} guardado en el servidor.`);
      edit(null);
      if (kind === 'products' || kind === 'categories') setFormOpen(false);
      resetAfterMutation();
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setActionError(formatAdminMutationError(reason));
    }
    finally { setBusy(false); action.current = false; }
  }

  async function remove(entity: AdminEntity): Promise<void> {
    if (kind === 'employees' || action.current || uncertain || !window.confirm(`¿Eliminar ${entity.name}?`)) return;
    action.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await deleteAdmin(kind, entity.id);
      setNotice(`${entity.name} dado de baja en el servidor.`);
      resetAfterMutation();
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setActionError(formatAdminMutationError(reason));
    }
    finally { setBusy(false); action.current = false; }
  }

  async function createReference(kindToCreate: 'categories' | 'option-groups'): Promise<void> {
    if (quickBusy || quickName.trim() === '' || uncertain) return;
    setQuickBusy(true);
    setQuickError(null);
    try {
      const saved = kindToCreate === 'categories'
        ? await writeAdmin('categories', { name: quickName.trim(), isActive: true })
        : await writeAdmin('option-groups', { name: quickName.trim(), pricingScope: 'GLOBAL' });
      if (kindToCreate === 'categories') {
        setCategories((current) => [...current, saved as AdminCategory].sort((a, b) => a.name.localeCompare(b.name)));
        setForm((current) => ({ ...current, categoryId: saved.id }));
      } else {
        setGroups((current) => [...current, saved as AdminGroup].sort((a, b) => a.name.localeCompare(b.name)));
        setGroupId(saved.id);
      }
      setQuickName('');
      setQuickError(null);
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setQuickError(formatAdminMutationError(reason));
    } finally {
      setQuickBusy(false);
    }
  }

  const productDataFields = (
    <>
      <label>Categoría
        <select value={String(form.categoryId ?? '')} required disabled={referencesLoading}
          onChange={(event) => setForm((previous) => ({ ...previous, categoryId: event.target.value }))}>
          <option value="">Selecciona una categoría</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          <option value={NEW_REFERENCE}>Registrar categoría…</option>
        </select>
      </label>
      {FIELDS.products.filter((field) => field.key !== 'categoryId' && (editing !== null || field.key !== 'reason'))
        .map((field) => (
          <label
            key={field.key}
            className={field.key === 'description' || field.key === 'reason' ? 'admin-product-field-full' : undefined}
          >
            {field.label}
            {field.type === 'checkbox' ? (
              <input type="checkbox" checked={form[field.key] === true}
                onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.checked }))} />
            ) : (
              <input type={field.type === 'price' ? 'text' : field.type ?? 'text'} inputMode={field.type === 'price' ? 'decimal' : undefined}
                value={String(form[field.key] ?? '')}
                required={field.required} maxLength={field.key === 'description' ? 1500 : field.key === 'reason' ? 500 : undefined}
                placeholder={field.type === 'price' ? '0.00' : undefined}
                onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))} />
            )}
            {field.hint !== undefined && <span className="field-hint">{field.hint}</span>}
          </label>
        ))}
    </>
  );

  const formContent = kind === 'products' ? (
    <>
      {actionError !== null && formOpen && <p role="alert">{actionError}</p>}
      <section className="admin-product-card" aria-label="Datos del producto">
        <h3 className="admin-product-section-title">
          {editing === null ? 'Datos del producto' : `Editar ${editing.name}`}
        </h3>
        <div className="admin-product-grid">
          {productDataFields}
        </div>
        {form.categoryId === NEW_REFERENCE && <section className="admin-quick-create" aria-labelledby="quick-category-title">
          <h4 id="quick-category-title">Nueva categoría</h4>
          <label>Nombre de la categoría
            <input value={quickName} maxLength={120} required onChange={(event) => setQuickName(event.target.value)} />
          </label>
          <div className="admin-inline-actions">
            <button type="button" disabled={quickBusy || quickName.trim() === ''} onClick={() => { void createReference('categories'); }}>
              {quickBusy ? 'Creando…' : 'Crear categoría'}
            </button>
            <button type="button" className="secondary-button" disabled={quickBusy}
              onClick={() => { setForm((previous) => ({ ...previous, categoryId: '' })); setQuickName(''); setQuickError(null); }}>
              Cancelar
            </button>
          </div>
          {quickError !== null && <p role="alert">{quickError}</p>}
        </section>}
      </section>
      {editing === null && <ProductOptionsFields key={optionsVersion} value={newOptions} onChange={setNewOptions} onBlocked={setOptionsBlocked} disabled={busy || uncertain} />}
      <div className="admin-product-dialog-footer">
        {formOpen && <button type="button" className="admin-product-btn-cancel" disabled={busy} onClick={closeForm}>Cancelar</button>}
        <button type="submit" className="admin-product-btn-submit" disabled={busy || uncertain || loading || quickBusy || (editing === null && optionsBlocked)}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </>
  ) : (
    <>
      {actionError !== null && formOpen && <p role="alert">{actionError}</p>}
      {kind !== 'categories' && <h3>{editing === null ? `Crear ${LABELS[kind].toLowerCase()}` : `Editar ${editing.name}`}</h3>}
      {kind === 'option-values' && editing === null && <>
        <label>Grupo de opciones
          <select value={groupId} required disabled={referencesLoading}
            onChange={(event) => setGroupId(event.target.value)}>
            <option value="">Selecciona un grupo</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            <option value={NEW_REFERENCE}>Registrar grupo…</option>
          </select>
        </label>
        {groupId === NEW_REFERENCE && <section className="admin-quick-create" aria-labelledby="quick-group-title">
          <h4 id="quick-group-title">Nuevo grupo de opciones</h4>
          <label>Nombre del grupo
            <input value={quickName} maxLength={120} required onChange={(event) => setQuickName(event.target.value)} />
          </label>
          <p className="field-hint">El recargo de sus valores se aplica igual a todos los productos.</p>
          <div className="admin-inline-actions">
            <button type="button" disabled={quickBusy || quickName.trim() === ''} onClick={() => { void createReference('option-groups'); }}>
              {quickBusy ? 'Creando…' : 'Crear grupo'}
            </button>
            <button type="button" className="secondary-button" disabled={quickBusy}
              onClick={() => { setGroupId(''); setQuickName(''); setQuickError(null); }}>
              Cancelar
            </button>
          </div>
          {quickError !== null && <p role="alert">{quickError}</p>}
        </section>}
      </>}
      {FIELDS[kind].filter((field) => {
        if (editing === null) return field.key !== 'reason';
        return field.key !== 'password' && field.key !== 'username';
      })
        .map((field) => <label key={field.key}>{field.label}
          {field.type === 'checkbox' ? <input type="checkbox" checked={form[field.key] === true}
            onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.checked }))} />
            : field.type === 'area' ? <select value={String(form[field.key] ?? '')}
              disabled={referencesLoading}
              onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))}>
              <option value="">Sin área (entrega inmediata)</option>
              {preparationAreas.map((area) => <option key={area.id} value={area.id}>{area.name}{area.isActive ? '' : ' (deshabilitada)'}</option>)}
            </select>
            : field.type === 'role' ? <select value={String(form[field.key] ?? '')}
              onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))}>
              {form.role === 'GERENTE' && <option value="GERENTE" disabled>GERENTE (legado, no asignable)</option>}
              {['CAJERO', 'PREPARACION', 'ADMINISTRADOR']
                .map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
              : <input type={field.type === 'price' ? 'text' : field.type ?? 'text'} inputMode={field.type === 'price' ? 'decimal' : undefined}
                value={String(form[field.key] ?? '')}
                required={field.required} maxLength={field.key === 'description' ? 1500 : field.key === 'reason' ? 500 : undefined}
                placeholder={field.type === 'price' ? '0.00' : undefined}
                onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))} />}
          {field.hint !== undefined && <span className="field-hint">{field.hint}</span>}
        </label>)}
      {kind === 'categories' ? (
        <>
          <div className="admin-product-dialog-footer">
            <button type="button" className="admin-product-btn-cancel" disabled={busy} onClick={closeForm}>Cancelar</button>
            <button type="submit" className="admin-product-btn-submit" disabled={busy || uncertain || loading || quickBusy}>{busy ? 'Guardando…' : 'Guardar'}</button>
          </div>
          {uncertain && <button type="button" disabled={loading} onClick={reload}>Consultar lista antes de continuar</button>}
        </>
      ) : (
        <>
          <button type="submit" disabled={busy || uncertain || loading || quickBusy}>{busy ? 'Guardando…' : 'Guardar'}</button>
          {editing !== null && <button type="button" disabled={busy} onClick={() => edit(null)}>Cancelar edición</button>}
        </>
      )}
    </>
  );

  return <section aria-labelledby="admin-collection-title" className={`admin-panel admin-collection admin-collection-${kind}`}>
    <h2 id="admin-collection-title">{LABELS[kind]}</h2>
    <p>Los cambios se confirman únicamente con la respuesta de la API. No se habilitan servicios externos ni restablecimiento de NIP.</p>
    {kind === 'products' && <button type="button" className="admin-add-product" disabled={busy || loading}
      onClick={() => openForm(null)}>Añadir producto</button>}
    {kind === 'categories' && <button type="button" className="admin-add-product" disabled={busy || loading}
      onClick={() => openForm(null)}>Añadir categoría</button>}
    {kind !== 'employees' && <label className="admin-inline"><input type="checkbox" checked={includeDeleted}
      onChange={(event) => { setIncludeDeleted(event.target.checked); setIndex(0); setCursors([null]); }} /> Mostrar dados de baja</label>}
    {!formOpen && <button type="button" disabled={busy || loading} onClick={reload}>{uncertain ? 'Consultar lista antes de continuar' : 'Actualizar lista'}</button>}
    {error !== null && <p role="alert">{error}</p>}
    {actionError !== null && !formOpen && <p role="alert">{actionError}</p>}
    {notice !== null && <p role="status">{notice}</p>}
    {!loading && items.length === 0 && error === null && <p role="status">No hay registros en esta página.</p>}
    <ul className="admin-list">
      {orderedItems.map((item) => <li key={item.id}>
        <strong>{entityLabel(kind, item)}</strong> <span>ID {item.id}</span>
        {kind === 'option-values' && 'optionGroupId' in item && <span className="admin-option-group-label">Grupo: {groupName.get(item.optionGroupId) ?? `ID ${item.optionGroupId}`}</span>}
        {kind === 'products' && 'imageUrl' in item && item.imageUrl === null && <span className="admin-no-image">Sin imagen</span>}
        {'basePriceCents' in item && <span>{formatMxnCents(item.basePriceCents)}</span>}
        {kind === 'products' && 'isAvailable' in item && <span className={`admin-product-state${item.isAvailable ? '' : ' admin-product-state-soldout'}`}>{item.isAvailable ? 'Disponible' : 'Agotado'}</span>}
        {kind === 'categories' && 'preparationAreaName' in item && (
          <span>{item.preparationAreaName ?? 'Entrega inmediata'}</span>
        )}
        {'role' in item && <><span className="admin-employee-role">{item.role}</span><span className={`admin-employee-state${item.isActive ? '' : ' admin-employee-state-inactive'}`}>{item.isActive ? 'Activo' : 'Inactivo'}</span></>}
        {'deletedAt' in item && item.deletedAt !== null && <span> · Baja registrada</span>}
        <button type="button" disabled={busy || uncertain || 'deletedAt' in item && item.deletedAt !== null}
          onClick={() => kind === 'products' || kind === 'categories' ? openForm(item) : edit(item)}>Editar</button>
        {kind === 'products' && 'basePriceCents' in item && <button type="button" disabled={busy}
          onClick={() => {
            if (configuration?.id !== item.id) { setPendingConfiguration(undefined); setConfiguration(item); }
            setConfigurationOpen(true);
          }}>Opciones de {item.name}</button>}
        {kind !== 'employees' && <button type="button" disabled={busy || uncertain || 'deletedAt' in item && item.deletedAt !== null}
          onClick={() => { void remove(item); }}>Dar de baja</button>}
      </li>)}
    </ul>
    <nav aria-label={`Páginas de ${LABELS[kind]}`} className="kitchen-pagination">
      <button type="button" disabled={loading || index === 0} onClick={() => changePage(false)}>Página anterior</button>
      <span>Página {index + 1}</span>
      <button type="button" disabled={loading || nextCursor === null} onClick={() => changePage(true)}>Página siguiente</button>
    </nav>
    {kind === 'products' ? (
      formOpen && <PosDialog
        titleId="product-form-title"
        title={editing === null ? 'Añadir producto' : `Editar ${editing.name}`}
        description="Completa los datos y, si quieres, asigna grupos y valores. La configuración se guarda después del alta."
        className="admin-options-dialog admin-product-dialog"
        onClose={closeForm}
        hideClose={busy || quickBusy}
        dismissible={!busy && !quickBusy}
      >
        <div className="admin-options-dialog-content">
          <form className="admin-form admin-product-form" onSubmit={(event) => { void submit(event); }}>{formContent}</form>
        </div>
      </PosDialog>
    ) : kind === 'categories' ? (
      formOpen && <PosDialog
        titleId="category-form-title"
        title={editing === null ? 'Añadir categoría' : `Editar ${editing.name}`}
        description="Escribe el nombre y define si la categoría está activa. Los cambios se guardan al confirmar."
        className="admin-options-dialog admin-product-dialog"
        onClose={closeForm}
        hideClose={busy}
        dismissible={!busy}
      >
        <div className="admin-options-dialog-content">
          <form className="admin-form admin-product-form" onSubmit={(event) => { void submit(event); }}>{formContent}</form>
        </div>
      </PosDialog>
    ) : (
      <form className="admin-form" onSubmit={(event) => { void submit(event); }}>{formContent}</form>
    )}
    {configuration !== null && <ConfigurationEditor key={configuration.id} product={configuration} pending={pendingConfiguration} open={configurationOpen} onClose={() => setConfigurationOpen(false)} />}
  </section>;
}

export function AdminPage({ mode = 'configuracion' }: { mode?: 'configuracion' | 'reportes' } = {}) {
  const location = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const section = location.pathname.split('/').filter(Boolean)[2];
  const isReports = mode === 'reportes';
  const effectiveSection = !isReports && section === undefined ? 'catalogo' : section;
  const configuration = effectiveSection === 'configuracion';
  const customers = effectiveSection === 'clientes';
  const storeSchedule = effectiveSection === 'horario';
  const appearance = effectiveSection === 'apariencia';
  const kind: AdminKind = effectiveSection === 'catalogo' ? 'products'
    : effectiveSection === 'categorias' ? 'categories' : effectiveSection === 'grupos' ? 'option-groups'
      : effectiveSection === 'personal' ? 'employees' : 'products';
  useEffect(() => { heading.current?.focus(); }, [location.pathname]);
  // Al salir del área administrativa (logout, cambio de actor o ruta) se pierde
  // el contexto en memoria; no hay persistencia de datos privados.
  useEffect(() => clearAdminContext, []);
  // Enlaces antiguos a la sección retirada siguen funcionando: Valores vive
  // dentro de Grupos de opciones.
  if (section === 'valores') return <Navigate to="/terminal/administracion/grupos" replace />;
  if (!isReports && (section === 'ventas' || section === 'pedidos' || section === 'caja')) {
    return <Navigate to={`/terminal/reportes/${section}`} replace />;
  }
  return <div className={`terminal-admin terminal-admin-shell${isReports ? ' terminal-admin-no-sidebar' : ''}`}>
    {!isReports && (
      <aside className="admin-sidebar">
        <nav aria-label="Secciones de configuración">
          <div className="admin-nav-group">
            <p className="admin-nav-label">Catálogo</p>
            <ul>
              <li>
                <NavLink
                  to="/terminal/administracion/catalogo"
                  className={({ isActive }) => (isActive || effectiveSection === 'catalogo' ? 'active' : undefined)}
                >
                  {LABELS.products}
                </NavLink>
              </li>
              <li><NavLink to="/terminal/administracion/categorias">{LABELS.categories}</NavLink></li>
              <li><NavLink to="/terminal/administracion/grupos">{LABELS['option-groups']}</NavLink></li>
              <li><NavLink to="/terminal/administracion/areas-preparacion">Áreas de Preparación</NavLink></li>
              <li><NavLink to="/terminal/administracion/clientes">Clientes</NavLink></li>
            </ul>
          </div>
          <div className="admin-nav-group">
            <p className="admin-nav-label">Equipo</p>
            <ul>
              <li><NavLink to="/terminal/administracion/personal">{LABELS.employees}</NavLink></li>
              <li><NavLink to="/terminal/administracion/horario">Horario y pedidos</NavLink></li>
              <li><NavLink to="/terminal/administracion/apariencia">Apariencia</NavLink></li>
              <li><NavLink to="/terminal/administracion/configuracion">Info de sesión</NavLink></li>
            </ul>
          </div>
        </nav>
      </aside>
    )}
    <section className="admin-main" aria-labelledby="admin-title">
      <h1 id="admin-title" ref={heading} tabIndex={-1}>{isReports ? 'Reportes' : 'Configuración'}</h1>
      {isReports ? (
        <ReportesPage />
      ) : configuration ? (
        <SessionSettings />
      ) : storeSchedule ? (
        <AdminStorePage />
      ) : appearance ? (
        <AdminAppearancePage />
      ) : customers ? (
        <AdminCustomersPage />
      ) : effectiveSection === 'catalogo' ? (
        <AdminProductsPage catalog={<Collection key="products" kind="products" />} />
      ) : effectiveSection === 'categorias' ? (
        <AdminCategoriesPage catalog={<Collection key="categories" kind="categories" />} />
      ) : effectiveSection === 'grupos' ? (
        <AdminOptionGroupsPage />
      ) : effectiveSection === 'areas-preparacion' ? (
        <AdminPreparationAreasPage />
      ) : (
        <Collection key={kind} kind={kind} />
      )}
    </section>
  </div>;
}
