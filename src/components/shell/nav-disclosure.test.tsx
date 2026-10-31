// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

const nav = vi.hoisted(() => ({ pathname: '/panel' }));
vi.mock('@/i18n/navigation', () => ({ usePathname: () => nav.pathname }));

const { NavDisclosure } = await import('./nav-disclosure');

function ui() {
  return (
    <NavDisclosure label="Menü">
      <button type="button">Profil</button>
    </NavDisclosure>
  );
}

describe('NavDisclosure (dar ekran menüsü)', () => {
  beforeEach(() => {
    nav.pathname = '/panel';
  });

  it('düğme içeriği açar/kapatır; içerik hep DOM’da, düğmeyle bağlı', async () => {
    renderWithProviders(ui());
    const button = screen.getByRole('button', { name: 'Menü' });
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
    expect(panel?.textContent).toBe('Profil');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel?.className).toContain('hidden');

    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.className).not.toMatch(/(^|\s)hidden(\s|$)/);

    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('Esc kapatır ve odağı düğmeye döndürür', async () => {
    renderWithProviders(ui());
    const button = screen.getByRole('button', { name: 'Menü' });
    await userEvent.click(button);
    screen.getByRole('button', { name: 'Profil' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('başka sayfaya geçince kapanır', async () => {
    const { rerender } = renderWithProviders(ui());
    const button = screen.getByRole('button', { name: 'Menü' });
    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    nav.pathname = '/profil';
    act(() => rerender(ui()));
    expect(screen.getByRole('button', { name: 'Menü' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
  });
});
