import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { centsToPesosInput, formatMxnCents, parsePesosToCents } from '../../../../shared/utils/money';
import {
  deleteAdmin,
  formatAdminError,
  formatAdminMutationError,
  getConfiguration,
  isUncertainAdminMutation,
  putConfiguration,
  writeAdmin,
  type AdminConfiguration,
  type AdminGroup,
  type AdminProduct,
  type AdminValue,
} from '../adminApi';
import { listAllAdmin } from '../adminReferences';
import { PosDialog } from '../../pos/PosDialog';

type PricingScope = AdminGroup['pricingScope'];
type SelectionTarget = { min: number; max: number };

type GroupDialogState =
  | { mode: 'create' }
  | { mode: 'edit'; group: AdminGroup };

type ValueDialogState =
  | { mode: 'create'; group: AdminGroup }
  | { mode: 'edit'; group: AdminGroup; value: AdminValue };

type GroupInput = { name: string; pricingScope: PricingScope; productId?: string; limits: SelectionTarget };
type ValueInput = { name: string; isAvailable: boolean; globalSurchargeCents?: string | null };

/** Case- and accent-insensitive comparison for the group search. */
export function normalizeGroupSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

function sortGroups(groups: AdminGroup[]): AdminGroup[] {
  return [...groups].sort((left, right) => left.name.localeCompare(right.name));
}

function limitsFor(target: SelectionTarget, total: number, available: number): { minSelections: number; maxSelections: number } {
  const maxSelections = Math.min(Math.max(target.max, 0), total);
  const minSelections = Math.min(Math.max(target.min, 0), available, maxSelections);
  return { minSelections, maxSelections };
}

function targetKey(groupId: string, productId: string): string {
  return `${groupId}:${productId}`;
}

/**
 * A newly associated group keeps every other configured group and value.
 * The target is clamped to the total values and the available subset.
 */
function configuredGroup(
  group: AdminGroup,
  groupValues: AdminValue[],
  target?: SelectionTarget,
): AdminConfiguration['groups'][number] {
  const values = groupValues
    .filter((value) => value.deletedAt === null)
    .map((value) => ({
      valueId: value.id,
      surchargeOverrideCents: group.pricingScope === 'PER_PRODUCT' ? '0' : null,
    }));
  const limits = target === undefined
    ? { minSelections: 0, maxSelections: values.length === 0 ? 0 : 1 }
    : limitsFor(target, values.length, groupValues.filter((value) => value.deletedAt === null && value.isAvailable).length);
  return {
    groupId: group.id,
    ...limits,
    values,
  };
}

function GroupDialog({ mode, group, groupValues, writing, uncertain, error, onClose, onSubmit }: {
  mode: 'create' | 'edit';
  group?: AdminGroup;
  groupValues: AdminValue[];
  writing: boolean;
  uncertain: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: GroupInput) => void;
}) {
  const [name, setName] = useState(group?.name ?? '');
  const [pricingScope, setPricingScope] = useState<PricingScope>(group?.pricingScope ?? 'GLOBAL');
  const [productId, setProductId] = useState('');
  const [minSelections, setMinSelections] = useState(0);
  const [maxSelections, setMaxSelections] = useState(mode === 'edit' ? Math.min(1, groupValues.length) : 1);
  const [assignedTotal, setAssignedTotal] = useState(groupValues.length);
  const [assignedAvailable, setAssignedAvailable] = useState(groupValues.filter((value) => value.isAvailable).length);
  const [localError, setLocalError] = useState<string | null>(null);
  const [associationState, setAssociationState] = useState<'idle' | 'loading' | 'found' | 'missing' | 'error'>('idle');
  const [associationError, setAssociationError] = useState<string | null>(null);
  const [associationRefresh, setAssociationRefresh] = useState(0);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productsRefresh, setProductsRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setProductsLoading(true);
    setProductsError(null);
    listAllAdmin('products', controller.signal)
      .then((result) => { if (!controller.signal.aborted) setProducts(result); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setProductsError(formatAdminError(reason)); })
      .finally(() => { if (!controller.signal.aborted) setProductsLoading(false); });
    return () => controller.abort();
  }, [productsRefresh]);

  useEffect(() => {
    if (mode !== 'edit' || group === undefined || productId === '') {
      setAssociationState('idle');
      setAssociationError(null);
      setAssignedTotal(groupValues.length);
      setAssignedAvailable(groupValues.filter((value) => value.isAvailable).length);
      if (mode === 'edit') {
        setMinSelections(0);
        setMaxSelections(Math.min(1, groupValues.length));
      }
      return;
    }
    const controller = new AbortController();
    setAssociationState('loading');
    setAssociationError(null);
    setAssignedTotal(0);
    setAssignedAvailable(0);
    // Never carry one product's limits into another product.
    setMinSelections(0);
    setMaxSelections(0);
    getConfiguration(productId, controller.signal)
      .then((configuration) => {
        if (controller.signal.aborted) return;
        const entry = configuration.groups.find((item) => item.groupId === group.id);
        if (entry !== undefined) {
          setMinSelections(entry.minSelections);
          setMaxSelections(entry.maxSelections);
          const assigned = new Set(entry.values.map((item) => item.valueId));
          const available = groupValues.filter((value) => assigned.has(value.id) && value.isAvailable).length;
          setAssignedTotal(entry.values.length);
          setAssignedAvailable(available);
          setAssociationState('found');
        } else {
          setMinSelections(0);
          setMaxSelections(Math.min(1, groupValues.length));
          setAssignedTotal(groupValues.length);
          setAssignedAvailable(groupValues.filter((value) => value.isAvailable).length);
          setAssociationState('missing');
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setAssociationState('error');
          setAssociationError(formatAdminError(reason));
        }
      });
    return () => controller.abort();
  }, [mode, group, productId, associationRefresh]);

  function validate(): string | null {
    if (!Number.isInteger(minSelections) || minSelections < 0 || minSelections > 100) {
      return 'El mínimo debe ser un entero entre 0 y 100.';
    }
    if (!Number.isInteger(maxSelections) || maxSelections < 0 || maxSelections > 100) {
      return 'El máximo debe ser un entero entre 0 y 100.';
    }
    if (minSelections > maxSelections) return 'El mínimo no puede ser mayor que el máximo.';
    if (mode === 'edit' && productId !== '') {
      if (minSelections > assignedAvailable) {
        return `El mínimo no puede superar la cantidad actual de valores disponibles (${assignedAvailable}).`;
      }
      if (maxSelections > assignedTotal) {
        return `El máximo no puede superar la cantidad actual de valores asignados (${assignedTotal}).`;
      }
    }
    return null;
  }

  const associationBlocked = mode === 'edit' && productId !== ''
    && (associationState === 'idle' || associationState === 'loading' || associationState === 'error');

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (writing || uncertain || associationBlocked) return;
    const validation = validate();
    if (validation !== null) {
      setLocalError(validation);
      return;
    }
    setLocalError(null);
    if (!event.currentTarget.checkValidity()) return;
    onSubmit({
      name: name.trim(),
      pricingScope,
      productId: productId === '' ? undefined : productId,
      limits: { min: minSelections, max: maxSelections },
    });
  }

  const visibleError = localError ?? error;

  return <PosDialog
    titleId="option-group-dialog-title"
    title={mode === 'create' ? 'Añadir grupo de opciones' : `Editar grupo ${group?.name ?? ''}`}
    description={mode === 'create'
      ? 'Define el grupo y, si quieres, asígnalo a un producto con sus límites de selección.'
      : 'Actualiza el grupo y, si eliges un producto, sus límites de selección.'}
    className="admin-option-group-dialog"
    onClose={onClose}
    hideClose={writing}
    dismissible={!writing}
  >
    <form className="admin-option-group-form" onSubmit={submit}>
      <div className="admin-option-dialog-body">
        {visibleError !== null && <p role="alert">{visibleError}</p>}
        {uncertain && <p className="field-hint">Cierra esta ventana y usa «Consultar listas y configuraciones» antes de volver a guardar.</p>}
        <fieldset className="admin-option-dialog-section">
          <legend>Datos del grupo</legend>
          <label>Nombre del grupo
            <input value={name} maxLength={120} required autoComplete="off" onChange={(event) => setName(event.target.value)} />
          </label>
          <label>Tipo de recargo
            <select value={pricingScope} onChange={(event) => setPricingScope(event.target.value === 'PER_PRODUCT' ? 'PER_PRODUCT' : 'GLOBAL')}>
              <option value="GLOBAL">Global: igual en todos los productos</option>
              <option value="PER_PRODUCT">Por producto</option>
            </select>
          </label>
        </fieldset>
        <fieldset className="admin-option-dialog-section">
          <legend>Asociación a producto</legend>
          <label>Producto (opcional)
            <select value={productId} disabled={productsLoading || associationState === 'loading'}
              onChange={(event) => setProductId(event.target.value)}>
              <option value="">No asociar a un producto</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>
          <div className="admin-option-dialog-grid">
            <label>Mínimo de selecciones
              <input type="number" min={0} max={100} step={1} value={minSelections} disabled={associationBlocked || productId === ''}
                onChange={(event) => setMinSelections(Number(event.target.value))} />
            </label>
            <label>Máximo de selecciones
              <input type="number" min={0} max={100} step={1} value={maxSelections} disabled={associationBlocked || productId === ''}
                onChange={(event) => setMaxSelections(Number(event.target.value))} />
            </label>
          </div>
          <p className="field-hint">
            {productId === ''
              ? 'Selecciona un producto para definir sus límites de selección.'
              : mode === 'create'
                ? 'Objetivo 0–100. Se aplicará conforme agregues valores; mientras el grupo esté vacío el servidor guarda 0/0.'
                : `Máximo ${assignedTotal}; mínimo limitado por ${assignedAvailable} ${assignedAvailable === 1 ? 'valor disponible' : 'valores disponibles'} en este producto.`}
          </p>
          <p className="field-hint">
            La asociación enlaza el grupo y sus valores. Los valores nuevos se agregan automáticamente a los productos que usan
            el grupo; ajusta los límites de cada producto desde Editar grupo.
          </p>
          {mode === 'edit' && productId !== '' && associationState === 'loading' && <p role="status">Consultando límites actuales del producto…</p>}
          {mode === 'edit' && productId !== '' && associationState === 'found' && <p role="status">Límites actuales del producto cargados.</p>}
          {mode === 'edit' && productId !== '' && associationState === 'missing' && <p role="status">El producto no tiene este grupo; se añadirá con los límites indicados al guardar.</p>}
          {mode === 'edit' && productId !== '' && associationState === 'error' && <>
            <p role="alert">{associationError}</p>
            <button type="button" className="secondary-button" disabled={writing}
              onClick={() => setAssociationRefresh((value) => value + 1)}>Reintentar límites del producto</button>
          </>}
          {productsLoading && <p role="status">Cargando productos…</p>}
          {productsError !== null && <p role="alert">{productsError}</p>}
          {(productsError !== null || productsLoading) && <button type="button" className="secondary-button" disabled={productsLoading || writing}
            onClick={() => setProductsRefresh((value) => value + 1)}>Reintentar productos</button>}
        </fieldset>
      </div>
      <footer className="admin-option-dialog-footer">
        <button type="button" className="secondary-button" disabled={writing} onClick={onClose}>Cancelar</button>
        <button type="submit" disabled={writing || uncertain || associationBlocked || name.trim() === ''}>{writing ? 'Guardando…' : mode === 'create' ? 'Crear grupo' : 'Guardar grupo'}</button>
      </footer>
    </form>
  </PosDialog>;
}

function ValueDialog({ group, value, writing, uncertain, error, onClose, onSubmit }: {
  group: AdminGroup;
  value?: AdminValue;
  writing: boolean;
  uncertain: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: ValueInput) => void;
}) {
  const [name, setName] = useState(value?.name ?? '');
  const [surcharge, setSurcharge] = useState(value?.globalSurchargeCents == null ? '' : centsToPesosInput(value.globalSurchargeCents));
  const [isAvailable, setIsAvailable] = useState(value?.isAvailable ?? true);
  const [localError, setLocalError] = useState<string | null>(null);
  const visibleError = localError ?? error;

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (writing || uncertain || !event.currentTarget.checkValidity()) return;
    if (group.pricingScope === 'GLOBAL') {
      const text = surcharge.trim();
      const cents = text === '' ? null : parsePesosToCents(text);
      if (text !== '' && cents === null) {
        setLocalError('El recargo debe expresarse en pesos, con hasta dos decimales.');
        return;
      }
      setLocalError(null);
      onSubmit({ name: name.trim(), isAvailable, globalSurchargeCents: cents });
      return;
    }
    setLocalError(null);
    onSubmit({ name: name.trim(), isAvailable });
  }

  return <PosDialog
    titleId="option-value-dialog-title"
    title={value === undefined ? `Añadir valor a ${group.name}` : `Editar valor ${value.name}`}
    description={group.pricingScope === 'GLOBAL'
      ? 'El recargo global se aplica igual en todos los productos.'
      : 'Este grupo usa recargos específicos por producto; se configuran al asociar el grupo a un producto.'}
    className="admin-option-value-dialog"
    onClose={onClose}
    hideClose={writing}
    dismissible={!writing}
  >
    <form className="admin-option-value-form" onSubmit={submit}>
      <div className="admin-option-dialog-body">
        {visibleError !== null && <p role="alert">{visibleError}</p>}
        {uncertain && <p className="field-hint">Cierra esta ventana y usa «Consultar listas y configuraciones» antes de volver a guardar.</p>}
        <fieldset className="admin-option-dialog-section">
          <legend>Datos del valor</legend>
          <label>Nombre del valor
            <input value={name} maxLength={120} required autoComplete="off" onChange={(event) => setName(event.target.value)} />
          </label>
          {group.pricingScope === 'GLOBAL' && <label>Recargo global en pesos
            <input value={surcharge} inputMode="decimal" placeholder="0.00" onChange={(event) => setSurcharge(event.target.value)} />
            <span className="field-hint">Opcional. Se aplica igual a todos los productos.</span>
          </label>}
          <label className="admin-option-value-available">
            <input type="checkbox" checked={isAvailable} onChange={(event) => setIsAvailable(event.target.checked)} /> Disponible
          </label>
        </fieldset>
      </div>
      <footer className="admin-option-dialog-footer">
        <button type="button" className="secondary-button" disabled={writing} onClick={onClose}>Cancelar</button>
        <button type="submit" disabled={writing || uncertain || name.trim() === ''}>{writing ? 'Guardando…' : value === undefined ? 'Crear valor' : 'Guardar valor'}</button>
      </footer>
    </form>
  </PosDialog>;
}

export function AdminOptionGroupsPage() {
  const [groups, setGroups] = useState<AdminGroup[]>([]);
  const [values, setValues] = useState<AdminValue[]>([]);
  const [query, setQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [uncertainProducts, setUncertainProducts] = useState<Set<string>>(() => new Set());
  const [writing, setWriting] = useState(false);
  const [groupDialog, setGroupDialog] = useState<GroupDialogState | null>(null);
  const [valueDialog, setValueDialog] = useState<ValueDialogState | null>(null);
  const writeLock = useRef(false);
  const associatedProducts = useRef<Map<string, Set<string>>>(new Map());
  const pendingAssociations = useRef<Map<string, Set<string>>>(new Map());
  const targetLimits = useRef<Map<string, SelectionTarget>>(new Map());

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    void Promise.all([
      listAllAdmin('option-groups', controller.signal, showDeleted),
      listAllAdmin('option-values', controller.signal, showDeleted),
    ]).then(([nextGroups, nextValues]) => {
      if (controller.signal.aborted) return;
      setGroups(sortGroups(nextGroups));
      setValues(nextValues);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setLoadError(formatAdminError(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [refresh, showDeleted]);

  const filteredGroups = useMemo(() => {
    const needle = normalizeGroupSearch(query);
    return groups.filter((group) => (showDeleted || group.deletedAt === null)
      && (needle === '' || normalizeGroupSearch(group.name).includes(needle)));
  }, [groups, query, showDeleted]);

  const valuesByGroup = useMemo(() => {
    const index = new Map<string, AdminValue[]>();
    for (const value of values) {
      if (!showDeleted && value.deletedAt !== null) continue;
      const current = index.get(value.optionGroupId);
      if (current === undefined) index.set(value.optionGroupId, [value]);
      else current.push(value);
    }
    return index;
  }, [values, showDeleted]);

  function registerAssociation(groupId: string, productId: string): void {
    const products = associatedProducts.current.get(groupId) ?? new Set<string>();
    products.add(productId);
    associatedProducts.current.set(groupId, products);
  }

  function markAssociationUncertain(reason: unknown, productId: string, groupId: string): void {
    if (!isUncertainAdminMutation(reason)) return;
    setUncertain(true);
    setUncertainProducts((current) => {
      const next = new Set(current);
      next.add(productId);
      return next;
    });
    const pendingGroups = pendingAssociations.current.get(productId) ?? new Set<string>();
    pendingGroups.add(groupId);
    pendingAssociations.current.set(productId, pendingGroups);
  }

  function currentGroupValues(groupId: string, extra?: AdminValue): AdminValue[] {
    const byId = new Map<string, AdminValue>();
    for (const value of [...values, ...(extra === undefined ? [] : [extra])]) {
      if (value.optionGroupId === groupId && value.deletedAt === null) byId.set(value.id, value);
    }
    return [...byId.values()];
  }

  function availableAssignedCount(assigned: Array<{ valueId: string }>, groupValues: AdminValue[]): number {
    const byId = new Map(groupValues.map((value) => [value.id, value]));
    return assigned.filter((item) => byId.get(item.valueId)?.isAvailable === true).length;
  }

  /** Adds or updates the group in the product's current configuration without replacing other entries. */
  async function associateGroup(group: AdminGroup, productId: string, target: SelectionTarget): Promise<'added' | 'updated' | 'unchanged'> {
    const configuration = await getConfiguration(productId);
    const index = configuration.groups.findIndex((entry) => entry.groupId === group.id);
    if (index === -1) {
      const next: AdminConfiguration = {
        groups: [...configuration.groups, configuredGroup(group, currentGroupValues(group.id), target)],
      };
      await putConfiguration(productId, next);
      registerAssociation(group.id, productId);
      return 'added';
    }
    const entry = configuration.groups[index];
    const limits = limitsFor(
      target,
      entry.values.length,
      availableAssignedCount(entry.values, currentGroupValues(group.id)),
    );
    if (entry.minSelections === limits.minSelections && entry.maxSelections === limits.maxSelections) {
      registerAssociation(group.id, productId);
      return 'unchanged';
    }
    const groups = configuration.groups.map((current, currentIndex) => currentIndex === index
      ? { ...current, ...limits }
      : current);
    await putConfiguration(productId, { groups });
    registerAssociation(group.id, productId);
    return 'updated';
  }

  /**
   * Propagates a confirmed value to one associated product. Returns false when
   * the product already contains the value, so no redundant PUT is sent.
   */
  async function addValueToProduct(group: AdminGroup, productId: string, value: AdminValue): Promise<boolean> {
    const configuration = await getConfiguration(productId);
    const index = configuration.groups.findIndex((entry) => entry.groupId === group.id);
    const target = targetLimits.current.get(targetKey(group.id, productId));
    if (index === -1) {
      await putConfiguration(productId, {
        groups: [...configuration.groups, configuredGroup(group, currentGroupValues(group.id, value), target)],
      });
      return true;
    }
    const entry = configuration.groups[index];
    if (entry.values.some((item) => item.valueId === value.id)) return false;
    const nextValues = [...entry.values, { valueId: value.id, surchargeOverrideCents: group.pricingScope === 'PER_PRODUCT' ? '0' : null }];
    const available = availableAssignedCount(nextValues, currentGroupValues(group.id, value));
    const limits = target === undefined
      ? (() => {
          const maxSelections = Math.min(Math.max(entry.maxSelections, 1), nextValues.length);
          return { maxSelections, minSelections: Math.min(entry.minSelections, available, maxSelections) };
        })()
      : limitsFor(target, nextValues.length, available);
    const groups = configuration.groups.map((current, currentIndex) => currentIndex === index ? {
      ...current,
      ...limits,
      values: nextValues,
    } : current);
    await putConfiguration(productId, { groups });
    return true;
  }

  async function verifyAndReload(): Promise<void> {
    if (loading || writeLock.current) return;
    if (!uncertain) {
      setRefresh((value) => value + 1);
      return;
    }
    writeLock.current = true;
    setWriting(true);
    setLoadError(null);
    setError(null);
    try {
      const [nextGroups, nextValues] = await Promise.all([
        listAllAdmin('option-groups', undefined, showDeleted),
        listAllAdmin('option-values', undefined, showDeleted),
      ]);
      setGroups(sortGroups(nextGroups));
      setValues(nextValues);
      const productsToVerify = [...uncertainProducts];
      await Promise.all(productsToVerify.map(async (productId) => {
        const configuration = await getConfiguration(productId);
        const pendingGroups = pendingAssociations.current.get(productId);
        if (pendingGroups === undefined) return;
        for (const groupId of pendingGroups) {
          if (configuration.groups.some((entry) => entry.groupId === groupId)) registerAssociation(groupId, productId);
        }
      }));
      pendingAssociations.current = new Map();
      setUncertain(false);
      setUncertainProducts(new Set());
      setNotice(productsToVerify.length === 0
        ? 'Listas verificadas. Las escrituras vuelven a estar disponibles.'
        : `Listas y ${productsToVerify.length === 1 ? 'configuración del producto verificadas' : `${productsToVerify.length} configuraciones de producto verificadas`}. Las escrituras vuelven a estar disponibles.`);
    } catch (reason) {
      // Keep uncertain: a failed list/config read cannot prove the server state.
      setLoadError(formatAdminError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  function openCreateGroup(): void {
    if (writing || uncertain) return;
    setError(null);
    setNotice(null);
    setGroupDialog({ mode: 'create' });
  }

  function openEditGroup(group: AdminGroup): void {
    if (writing || uncertain || group.deletedAt !== null) return;
    setError(null);
    setNotice(null);
    setGroupDialog({ mode: 'edit', group });
  }

  function openCreateValue(group: AdminGroup): void {
    if (writing || uncertain || group.deletedAt !== null) return;
    setError(null);
    setNotice(null);
    setValueDialog({ mode: 'create', group });
  }

  function openEditValue(group: AdminGroup, value: AdminValue): void {
    if (writing || uncertain || value.deletedAt !== null) return;
    setError(null);
    setNotice(null);
    setValueDialog({ mode: 'edit', group, value });
  }

  function closeDialog(): void {
    if (writeLock.current) return;
    setGroupDialog(null);
    setValueDialog(null);
    setError(null);
  }

  function toggleGroup(groupId: string): void {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  async function createGroup(input: GroupInput): Promise<void> {
    if (writeLock.current || uncertain || loading) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await writeAdmin('option-groups', { name: input.name, pricingScope: input.pricingScope });
      if (input.productId !== undefined) targetLimits.current.set(targetKey(created.id, input.productId), { ...input.limits });
      // The POST is confirmed. Never repeat it if the optional association fails.
      setGroups((current) => sortGroups([...current, created]));
      setGroupDialog(null);
      setNotice(`Grupo ${created.name} creado en el servidor.`);
      if (input.productId !== undefined) {
        try {
          const association = await associateGroup(created, input.productId, input.limits);
          setNotice(association === 'added'
            ? `Grupo ${created.name} creado y asociado al producto con sus límites objetivo.`
            : association === 'updated'
              ? `Grupo ${created.name} creado. Los límites del producto se actualizaron sin cambiar sus valores.`
              : `Grupo ${created.name} creado. El producto ya tenía el grupo y esos límites; no se duplicó.`);
        } catch (reason) {
          markAssociationUncertain(reason, input.productId, created.id);
          setError(`El grupo ${created.name} ya se creó y aparece en la lista. No repitas su alta; ${formatAdminMutationError(reason)}`);
        }
      }
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  async function editGroup(group: AdminGroup, input: GroupInput): Promise<void> {
    if (writeLock.current || uncertain || loading) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await writeAdmin('option-groups', { name: input.name, pricingScope: input.pricingScope }, group.id);
      if (input.productId !== undefined) targetLimits.current.set(targetKey(saved.id, input.productId), { ...input.limits });
      setGroups((current) => sortGroups(current.map((item) => item.id === saved.id ? saved : item)));
      setGroupDialog(null);
      setNotice(`Grupo ${saved.name} guardado en el servidor.`);
      if (input.productId !== undefined) {
        try {
          const association = await associateGroup(saved, input.productId, input.limits);
          setNotice(association === 'added'
            ? `Grupo ${saved.name} guardado y asociado al producto con sus límites.`
            : association === 'updated'
              ? `Grupo ${saved.name} guardado. Se actualizaron los límites del producto conservando sus valores.`
              : `Grupo ${saved.name} guardado. El producto ya tenía el grupo y esos límites; no se duplicó.`);
        } catch (reason) {
          markAssociationUncertain(reason, input.productId, saved.id);
          setError(`El grupo ${saved.name} ya se guardó. No se pudo actualizar el producto; ${formatAdminMutationError(reason)}`);
        }
      }
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  async function removeGroup(group: AdminGroup): Promise<void> {
    if (writeLock.current || uncertain || loading || group.deletedAt !== null) return;
    if (!window.confirm(`¿Dar de baja el grupo ${group.name} y dejar de mostrarlo?`)) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      await deleteAdmin('option-groups', group.id);
      setNotice(`Grupo ${group.name} dado de baja en el servidor.`);
      setRefresh((value) => value + 1);
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  async function createValue(group: AdminGroup, input: ValueInput): Promise<void> {
    if (writeLock.current || uncertain || loading) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await writeAdmin('option-values', {
        name: input.name,
        isAvailable: input.isAvailable,
        ...(group.pricingScope === 'GLOBAL' ? { globalSurchargeCents: input.globalSurchargeCents ?? null } : {}),
      }, undefined, group.id);
      setValues((current) => [...current, created]);
      setValueDialog(null);
      setNotice(`Valor ${created.name} añadido al grupo ${group.name} y a los productos que lo usan.`);
      const productIds = [...(associatedProducts.current.get(group.id) ?? [])];
      if (productIds.length > 0) {
        const failedProducts: string[] = [];
        for (const productId of productIds) {
          try {
            await addValueToProduct(group, productId, created);
          } catch (reason) {
            markAssociationUncertain(reason, productId, group.id);
            failedProducts.push(productId);
          }
        }
        if (failedProducts.length > 0) {
          setError(`Valor ${created.name} añadido al grupo ${group.name} y a los productos que lo usan. No se pudieron ajustar los límites de selección en ${failedProducts.length === 1 ? 'un producto' : `${failedProducts.length} productos`}; revísalos desde Editar grupo.`);
        } else {
          setNotice(`Valor ${created.name} añadido al grupo ${group.name} y a los productos que lo usan.`);
        }
      }
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  async function editValue(group: AdminGroup, value: AdminValue, input: ValueInput): Promise<void> {
    if (writeLock.current || uncertain || loading) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await writeAdmin('option-values', {
        name: input.name,
        isAvailable: input.isAvailable,
        ...(group.pricingScope === 'GLOBAL' ? { globalSurchargeCents: input.globalSurchargeCents ?? null } : {}),
      }, value.id);
      setValues((current) => current.map((item) => item.id === saved.id ? saved : item));
      setValueDialog(null);
      setNotice(`Valor ${saved.name} guardado en el servidor.`);
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  async function removeValue(value: AdminValue): Promise<void> {
    if (writeLock.current || uncertain || loading || value.deletedAt !== null) return;
    if (!window.confirm(`¿Dar de baja el valor ${value.name}?`)) return;
    writeLock.current = true;
    setWriting(true);
    setError(null);
    setNotice(null);
    try {
      await deleteAdmin('option-values', value.id);
      setNotice(`Valor ${value.name} dado de baja en el servidor.`);
      setRefresh((current) => current + 1);
    } catch (reason) {
      if (isUncertainAdminMutation(reason)) setUncertain(true);
      setError(formatAdminMutationError(reason));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  }

  const dialogOpen = groupDialog !== null || valueDialog !== null;
  const groupDialogGroupValues = groupDialog?.mode === 'edit'
    ? values.filter((value) => value.optionGroupId === groupDialog.group.id && value.deletedAt === null)
    : [];

  return <section className="admin-panel admin-collection admin-collection-option-groups admin-option-groups-page" aria-labelledby="admin-option-groups-title">
    <header className="admin-option-groups-header">
      <div className="admin-option-groups-heading">
        <h2 id="admin-option-groups-title">Grupos de opciones</h2>
        <p>Organiza grupos, valores y límites de selección por producto.</p>
      </div>
      <button type="button" className="admin-option-groups-primary" disabled={loading || uncertain || writing}
        onClick={openCreateGroup}>Añadir grupo</button>
    </header>
    <div className="admin-option-groups-toolbar" role="search" aria-label="Filtros de grupos">
      <label className="admin-option-groups-search">Buscar grupos
        <input type="search" value={query} disabled={loading} placeholder="Nombre del grupo"
          aria-describedby="admin-option-groups-results"
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="admin-option-groups-tools">
        <span id="admin-option-groups-results" className="admin-option-groups-count" role="status">
          {filteredGroups.length} de {groups.length} {groups.length === 1 ? 'grupo' : 'grupos'}
        </span>
        <label className="admin-option-groups-deleted">
          <input type="checkbox" checked={showDeleted} disabled={loading || uncertain}
            onChange={(event) => setShowDeleted(event.target.checked)} /> Mostrar dados de baja
        </label>
        <button type="button" className="secondary-button" disabled={loading || writing} onClick={() => { void verifyAndReload(); }}>
          {uncertain ? 'Consultar listas y configuraciones' : 'Actualizar lista'}
        </button>
      </div>
    </div>
    {loading && <p role="status">Cargando grupos y valores…</p>}
    {loadError !== null && <p role="alert">{loadError}</p>}
    {error !== null && !dialogOpen && <p role="alert">{error}</p>}
    {notice !== null && <p role="status">{notice}</p>}
    {uncertain && !dialogOpen && <p role="alert">
      Resultado incierto: consulta las listas y {uncertainProducts.size > 0
        ? `${uncertainProducts.size === 1 ? 'la configuración del producto afectado' : `las configuraciones de ${uncertainProducts.size} productos afectados`}`
        : 'las configuraciones necesarias'} antes de repetir cualquier escritura.
    </p>}
    {!loading && loadError === null && filteredGroups.length === 0 && <div className="admin-option-groups-empty" role="status">
      <p>{query.trim() === '' ? 'Aún no hay grupos registrados.' : 'Ningún grupo coincide con la búsqueda.'}</p>
      {query.trim() !== '' && <button type="button" className="secondary-button" onClick={() => setQuery('')}>Limpiar búsqueda</button>}
    </div>}
    <ul className="admin-option-group-list">
      {filteredGroups.map((group) => {
        const isOpen = expanded.has(group.id);
        const groupValues = valuesByGroup.get(group.id) ?? [];
        const panelId = `option-group-panel-${group.id}`;
        const headerId = `option-group-header-${group.id}`;
        const available = groupValues.filter((value) => value.isAvailable && value.deletedAt === null).length;
        return <li key={group.id} className={`admin-option-group${group.deletedAt === null ? '' : ' admin-option-group-deleted'}`}>
          <div className="admin-option-group-header">
            <h3>
              <button type="button" className="admin-option-group-toggle" id={headerId}
                aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggleGroup(group.id)}>
                <span className="admin-option-group-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                <span className="admin-option-group-name">{group.name}</span>
                <span className="admin-option-group-pills">
                  <span className="admin-option-pill">{group.pricingScope === 'GLOBAL' ? 'Global' : 'Por producto'}</span>
                  <span className="admin-option-pill">{groupValues.length} {groupValues.length === 1 ? 'valor' : 'valores'}</span>
                  {group.deletedAt !== null && <span className="admin-option-pill admin-option-pill-muted">Baja</span>}
                </span>
              </button>
            </h3>
            <div className="admin-option-group-actions">
              <button type="button" disabled={writing || uncertain || group.deletedAt !== null}
                aria-label={`Editar grupo ${group.name}`} onClick={() => openEditGroup(group)}>Editar</button>
              <button type="button" className="admin-option-danger" disabled={writing || uncertain || group.deletedAt !== null}
                aria-label={`Dar de baja grupo ${group.name}`} onClick={() => { void removeGroup(group); }}>Dar de baja</button>
            </div>
          </div>
          <div id={panelId} className="admin-option-group-panel" role="region" aria-labelledby={headerId} hidden={!isOpen}>
            {groupValues.length === 0 && <div className="admin-option-group-empty">
              <p>Aún no hay valores en este grupo.</p>
              <button type="button" className="admin-option-group-add-value" disabled={writing || uncertain || group.deletedAt !== null}
                onClick={() => openCreateValue(group)}>Añadir valor</button>
            </div>}
            {groupValues.length > 0 && <ul className="admin-option-value-list">
              {groupValues.map((value) => <li key={value.id} className="admin-option-value">
                <div className="admin-option-value-summary">
                  <strong>{value.name}</strong>
                  {group.pricingScope === 'GLOBAL' && <span className="admin-option-value-pill">
                    {value.globalSurchargeCents === null ? 'Sin recargo global' : `Recargo ${formatMxnCents(value.globalSurchargeCents)}`}
                  </span>}
                  <span className={value.isAvailable
                    ? 'admin-option-value-pill admin-option-value-state'
                    : 'admin-option-value-pill admin-option-value-state admin-option-value-state-off'}>
                    {value.isAvailable ? 'Disponible' : 'No disponible'}
                  </span>
                  {value.deletedAt !== null && <span className="admin-option-value-pill admin-option-pill-muted">Baja</span>}
                </div>
                <div className="admin-option-value-actions">
                  <button type="button" disabled={writing || uncertain || value.deletedAt !== null}
                    aria-label={`Editar valor ${value.name}`} onClick={() => openEditValue(group, value)}>Editar</button>
                  <button type="button" className="admin-option-danger" disabled={writing || uncertain || value.deletedAt !== null}
                    aria-label={`Dar de baja valor ${value.name}`} onClick={() => { void removeValue(value); }}>Dar de baja</button>
                </div>
              </li>)}
            </ul>}
            {groupValues.length > 0 && <div className="admin-option-group-panel-footer">
              <button type="button" className="admin-option-group-add-value" disabled={writing || uncertain || group.deletedAt !== null}
                onClick={() => openCreateValue(group)}>Añadir valor</button>
              <p className="field-hint">
                {available} de {groupValues.length} {groupValues.length === 1 ? 'valor disponible' : 'valores disponibles'} para nuevos pedidos.
              </p>
            </div>}
          </div>
        </li>;
      })}
    </ul>
    {groupDialog !== null && <GroupDialog
      key={groupDialog.mode === 'edit' ? `edit-${groupDialog.group.id}` : 'create'}
      mode={groupDialog.mode}
      group={groupDialog.mode === 'edit' ? groupDialog.group : undefined}
      groupValues={groupDialogGroupValues}
      writing={writing}
      uncertain={uncertain}
      error={error}
      onClose={closeDialog}
      onSubmit={(input) => { void (groupDialog.mode === 'create' ? createGroup(input) : editGroup(groupDialog.group, input)); }}
    />}
    {valueDialog !== null && <ValueDialog
      key={valueDialog.mode === 'edit' ? `edit-${valueDialog.value.id}` : `create-${valueDialog.group.id}`}
      group={valueDialog.group}
      value={valueDialog.mode === 'edit' ? valueDialog.value : undefined}
      writing={writing}
      uncertain={uncertain}
      error={error}
      onClose={closeDialog}
      onSubmit={(input) => { void (valueDialog.mode === 'create' ? createValue(valueDialog.group, input) : editValue(valueDialog.group, valueDialog.value, input)); }}
    />}
  </section>;
}
