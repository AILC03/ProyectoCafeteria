import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  resolveAdminSection,
} from '../navigation/adminSections';

const CATEGORIAS_SPACE = ADMIN_SPACES.categorias;

/**
 * Categorías (DA2-07): catálogo CRUD.
 * Los reportes de participación por categoría se encuentran en la sección de Reportes.
 */
export function AdminCategoriesPage({
  catalog,
}: {
  now?: () => Date;
  /** Catálogo CRUD existente, inyectado para evitar dependencias circulares. */
  catalog?: ReactNode;
} = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resolved = resolveAdminSection(CATEGORIAS_SPACE, searchParams);

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  return (
    <div className="admin-categories-space">
      {catalog}
    </div>
  );
}
