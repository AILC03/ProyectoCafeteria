import { useEffect, useRef, useState } from 'react';
import { formatMxnCents } from '../../../shared/utils/money';
import {
  formatAvailabilityError,
  listAvailabilityCatalog,
  setCategoryAvailability,
  setOptionValueAvailability,
  setProductAvailability,
  type AvailabilityCatalog,
  type AvailabilityCategory,
  type AvailabilityOptionGroup,
  type AvailabilityOptionValue,
  type AvailabilityProduct,
  type AvailabilitySection,
} from './availabilityApi';

const emptyCatalog: AvailabilityCatalog = { categories: [], optionGroups: [] };

const sections: { value: AvailabilitySection; label: string }[] = [
  { value: 'products', label: 'Productos' },
  { value: 'optionValues', label: 'Valores de opciones' },
  { value: 'categories', label: 'Categorías' },
];

function disabledCount(items: readonly { isAvailable?: boolean; isActive?: boolean }[]): number {
  return items.filter((item) => item.isAvailable === false || item.isActive === false).length;
}

export function AvailabilityPage() {
  const [catalog, setCatalog] = useState<AvailabilityCatalog>(emptyCatalog);
  const [section, setSection] = useState<AvailabilitySection>('products');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const pending = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const current = ++request.current;
    setLoading(true);
    setError(null);
    setCatalog(emptyCatalog);
    listAvailabilityCatalog(controller.signal)
      .then((result) => {
        if (!cancelled && current === request.current) setCatalog(result);
      })
      .catch((reason) => {
        if (!cancelled && current === request.current) setError(formatAvailabilityError(reason));
      })
      .finally(() => {
        if (!cancelled && current === request.current) setLoading(false);
      });
    return () => { cancelled = true; controller.abort(); };
  }, [refresh]);

  async function toggle(key: string, action: () => Promise<unknown>, apply: () => void): Promise<void> {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    setBusy((previous) => ({ ...previous, [key]: true }));
    setActionError(null);
    try {
      // Local state changes only after the API's verified response, never optimistically.
      await action();
      apply();
    } catch (reason) {
      setActionError(formatAvailabilityError(reason));
    } finally {
      pending.current.delete(key);
      setBusy((previous) => ({ ...previous, [key]: false }));
      setTimeout(() => feedback.current?.focus(), 0);
    }
  }

  function toggleProduct(categoryId: string, product: AvailabilityProduct): void {
    const key = `product:${product.id}`;
    void toggle(key, () => setProductAvailability(product.id, !product.isAvailable), () => {
      setCatalog((previous) => ({
        ...previous,
        categories: previous.categories.map((category) => category.id === categoryId
          ? {
              ...category,
              products: category.products.map((item) => item.id === product.id
                ? { ...item, isAvailable: !product.isAvailable }
                : item),
            }
          : category),
      }));
    });
  }

  function toggleCategory(category: AvailabilityCategory): void {
    const key = `category:${category.id}`;
    void toggle(key, () => setCategoryAvailability(category.id, !category.isActive), () => {
      setCatalog((previous) => ({
        ...previous,
        categories: previous.categories.map((item) => item.id === category.id
          ? { ...item, isActive: !category.isActive }
          : item),
      }));
    });
  }

  function toggleValue(groupId: string, value: AvailabilityOptionValue): void {
    const key = `value:${value.id}`;
    void toggle(key, () => setOptionValueAvailability(value.id, !value.isAvailable), () => {
      setCatalog((previous) => ({
        ...previous,
        optionGroups: previous.optionGroups.map((group) => group.id === groupId
          ? {
              ...group,
              values: group.values.map((item) => item.id === value.id
                ? { ...item, isAvailable: !value.isAvailable }
                : item),
            }
          : group),
      }));
    });
  }

  const hasProducts = catalog.categories.some((category) => category.products.length > 0);
  const hasValues = catalog.optionGroups.some((group) => group.values.length > 0);

  return (
    <section className="terminal-availability" aria-labelledby="availability-title">
      <header className="availability-page-header"><div><h1 id="availability-title" tabIndex={-1}>Disponibilidad</h1>
        <p>Deshabilita productos, valores de opciones o categorías. Caja y administración pueden hacer cambios.</p></div>
        <button type="button" className="secondary-button" disabled={loading || pending.current.size > 0} onClick={() => { setActionError(null); setRefresh((value) => value + 1); }}>Actualizar</button>
      </header>
      <div className="availability-toolbar">
        <label htmlFor="availability-section">Gestionar</label>
        <select
          id="availability-section"
          value={section}
          onChange={(event) => { setActionError(null); setSection(event.target.value as AvailabilitySection); }}
        >
          {sections.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
      <div className="kitchen-feedback" ref={feedback} tabIndex={-1}>
        {actionError !== null && <p role="alert">{actionError}</p>}
      </div>
      {error !== null && <p role="alert">{error}</p>}
      {loading && <p className="availability-empty" role="status">Consultando disponibilidad…</p>}

      {!loading && error === null && section === 'products' && (
        !hasProducts
          ? <p className="availability-empty" role="status">No hay productos en el catálogo.</p>
          : <div className="availability-groups">
              {catalog.categories.map((category) => (
                <details key={category.id} className="availability-group">
                  <summary className="availability-group-summary">
                    <span className="availability-group-name">{category.name}</span>
                    <span className="availability-group-count">
                      {category.products.length} {category.products.length === 1 ? 'producto' : 'productos'}
                      {disabledCount(category.products) > 0 ? ` · ${disabledCount(category.products)} deshabilitados` : ''}
                    </span>
                  </summary>
                  {category.products.length === 0
                    ? <p className="availability-group-empty">Sin productos.</p>
                    : <ul className="availability-list">
                        {category.products.map((product) => {
                          const key = `product:${product.id}`;
                          const isBusy = busy[key] === true;
                          const label = `${product.isAvailable ? 'Agotar' : 'Habilitar'} ${product.name}`;
                          return (
                            <li key={product.id} className="availability-item">
                              <span className="availability-name">{product.name}</span>
                              <span className="availability-price">{formatMxnCents(product.basePriceCents)}</span>
                              <span className={`availability-state${product.isAvailable ? '' : ' availability-state-soldout'}`}>{product.isAvailable ? '● Disponible' : '○ Agotado'}</span>
                              <button type="button" className="secondary-button" aria-label={isBusy ? `Actualizando ${product.name}` : label} disabled={isBusy} onClick={() => toggleProduct(category.id, product)}>
                                {isBusy ? `Actualizando ${product.name}` : label}
                              </button>
                            </li>
                          );
                        })}
                      </ul>}
                </details>
              ))}
            </div>
      )}

      {!loading && error === null && section === 'optionValues' && (
        !hasValues
          ? <p className="availability-empty" role="status">No hay valores de opciones en el catálogo.</p>
          : <div className="availability-groups">
              {catalog.optionGroups.map((group: AvailabilityOptionGroup) => (
                <details key={group.id} className="availability-group">
                  <summary className="availability-group-summary">
                    <span className="availability-group-name">{group.name}</span>
                    <span className="availability-group-count">
                      {group.values.length} {group.values.length === 1 ? 'valor' : 'valores'}
                      {disabledCount(group.values) > 0 ? ` · ${disabledCount(group.values)} deshabilitados` : ''}
                    </span>
                  </summary>
                  {group.values.length === 0
                    ? <p className="availability-group-empty">Sin valores.</p>
                    : <ul className="availability-list">
                        {group.values.map((value) => {
                          const key = `value:${value.id}`;
                          const isBusy = busy[key] === true;
                          const label = `${value.isAvailable ? 'Deshabilitar' : 'Habilitar'} ${value.name}`;
                          return (
                            <li key={value.id} className="availability-item">
                              <span className="availability-name">{value.name}</span>
                              <span className={`availability-state${value.isAvailable ? '' : ' availability-state-soldout'}`}>{value.isAvailable ? 'Disponible' : 'Deshabilitado'}</span>
                              <button type="button" className="secondary-button" aria-label={isBusy ? `Actualizando ${value.name}` : label} disabled={isBusy} onClick={() => toggleValue(group.id, value)}>
                                {isBusy ? `Actualizando ${value.name}` : label}
                              </button>
                            </li>
                          );
                        })}
                      </ul>}
                </details>
              ))}
            </div>
      )}

      {!loading && error === null && section === 'categories' && (
        catalog.categories.length === 0
          ? <p className="availability-empty" role="status">No hay categorías en el catálogo.</p>
          : <ul className="availability-list">
              {catalog.categories.map((category) => {
                const key = `category:${category.id}`;
                const isBusy = busy[key] === true;
                const label = `${category.isActive ? 'Deshabilitar' : 'Habilitar'} ${category.name}`;
                return (
                  <li key={category.id} className="availability-item">
                    <span className="availability-name">{category.name}</span>
                    <span className={`availability-state${category.isActive ? '' : ' availability-state-soldout'}`}>{category.isActive ? 'Habilitada' : 'Deshabilitada'}</span>
                    <button type="button" className="secondary-button" aria-label={isBusy ? `Actualizando ${category.name}` : label} disabled={isBusy} onClick={() => toggleCategory(category)}>
                      {isBusy ? `Actualizando ${category.name}` : label}
                    </button>
                  </li>
                );
              })}
            </ul>
      )}
    </section>
  );
}
