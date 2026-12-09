import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  resolveAdminSection,
} from '../navigation/adminSections';

const PRODUCTOS_SPACE = ADMIN_SPACES.productos;

/**
 * Productos (DA2-06): catálogo CRUD.
 * Los reportes de productos se encuentran en la sección de Reportes.
 */
export function AdminProductsPage({
  catalog,
}: {
  now?: () => Date;
  /** Catálogo CRUD existente, inyectado para evitar dependencias circulares. */
  catalog: ReactNode;
} = { catalog: null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resolved = resolveAdminSection(PRODUCTOS_SPACE, searchParams);

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  return (
    <div className="admin-products-space">
      {catalog}
    </div>
  );
}
