import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import { SectionNav } from './SectionNav';

const items = [
  { id: 'historial', label: 'Historial de caja', href: '/terminal/administracion/caja' },
  {
    id: 'turno',
    label: 'Caja del turno',
    href: '/terminal/administracion/caja?vista=turno',
  },
];

describe('SectionNav', () => {
  test('expone navegación accesible con la sección activa marcada', () => {
    render(
      <MemoryRouter>
        <SectionNav ariaLabel="Secciones de caja" items={items} activeId="turno" />
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation', { name: 'Secciones de caja' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Historial de caja', 'Caja del turno']);
    expect(within(nav).getByRole('link', { name: 'Caja del turno' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Historial de caja' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(within(nav).getByRole('link', { name: 'Caja del turno' })).toHaveAttribute(
      'href',
      '/terminal/administracion/caja?vista=turno',
    );
  });

  test('no depende del color: el estado activo también está en el texto y aria-current', () => {
    render(
      <MemoryRouter>
        <SectionNav ariaLabel="Secciones de caja" items={items} activeId="historial" />
      </MemoryRouter>,
    );
    const active = screen.getByRole('link', { name: 'Historial de caja' });
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(active).toHaveClass('active');
  });
});
