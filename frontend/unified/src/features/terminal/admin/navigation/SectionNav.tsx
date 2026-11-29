import { Link } from 'react-router-dom';

export type SectionNavItem = {
  id: string;
  label: string;
  href: string;
};

/**
 * Selector de secciones administrativas (DA2-01).
 *
 * Se implementa como navegación real por URL: `aria-current` indica la sección
 * activa y el historial del navegador funciona sin estado adicional.
 */
export function SectionNav({
  ariaLabel,
  items,
  activeId,
}: {
  ariaLabel: string;
  items: readonly SectionNavItem[];
  activeId: string;
}) {
  return (
    <nav className="admin-sections" aria-label={ariaLabel}>
      <ul className="admin-sections-list">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={item.href}
              aria-current={item.id === activeId ? 'page' : undefined}
              className={
                item.id === activeId ? 'admin-sections-link active' : 'admin-sections-link'
              }
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
