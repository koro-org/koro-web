// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

const nav = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const { SiteNav } = await import('./site-nav');
const { SiteBottomBar } = await import('./site-bottom-bar');
const { SiteAccountMenu } = await import('./site-account-menu');
const { SiteBell, unreadText } = await import('./site-unread');

const S = tr.site;
const ITEMS = [
  { href: '/etkinlikler', label: S.nav.events },
  { href: '/kulupler', label: S.nav.clubs },
  { href: '/etkinliklerim', label: S.nav.tickets, wide: true },
];
const BAR = {
  label: S.bottomBar.label,
  discover: S.bottomBar.discover,
  tickets: S.bottomBar.tickets,
  notifications: S.bottomBar.notifications,
  profile: S.bottomBar.profile,
};

beforeEach(() => {
  nav.pathname = '/';
});

describe('SiteNav (üst menü)', () => {
  it('tek nav, bölüm içinde aria-current="true", sayfanın kendisinde "page"', () => {
    nav.pathname = '/kulupler/robotik';
    const { rerender } = renderWithProviders(<SiteNav label={S.nav.label} items={ITEMS} />);
    const menu = screen.getByRole('navigation', { name: S.nav.label });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([S.nav.events, S.nav.clubs, S.nav.tickets]);
    expect(within(menu).getByRole('link', { name: S.nav.clubs }).getAttribute('aria-current')).toBe(
      'true',
    );
    nav.pathname = '/etkinlikler';
    rerender(<SiteNav label={S.nav.label} items={ITEMS} />);
    expect(screen.getByRole('link', { name: S.nav.events }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: S.nav.clubs }).hasAttribute('aria-current')).toBe(
      false,
    );
    // Biletler dar ekranda alt çubukta: menüde yalnız geniş ekranda görünür.
    expect(screen.getByRole('link', { name: S.nav.tickets }).closest('li')?.className).toContain(
      'max-md:hidden',
    );
  });
});

describe('SiteBottomBar (mobil alt çubuk)', () => {
  it('dört sekme; ana sayfa ve keşif sayfalarında Keşfet seçili', () => {
    renderWithProviders(<SiteBottomBar labels={BAR} />);
    const bar = screen.getByRole('navigation', { name: S.bottomBar.label });
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/', '/etkinliklerim', '/bildirimler', '/profil']);
    expect(
      within(bar).getByRole('link', { name: S.bottomBar.discover }).getAttribute('aria-current'),
    ).toBe('page');
    expect(bar.className).toContain('md:hidden');
  });

  it('kulüp sayfasında Keşfet bölüm olarak, bilette Biletler seçili', () => {
    nav.pathname = '/kulupler/robotik';
    const { rerender } = renderWithProviders(<SiteBottomBar labels={BAR} />);
    expect(
      screen.getByRole('link', { name: S.bottomBar.discover }).getAttribute('aria-current'),
    ).toBe('true');
    nav.pathname = '/etkinliklerim/kayit/1/bilet';
    rerender(<SiteBottomBar labels={BAR} />);
    expect(
      screen.getByRole('link', { name: S.bottomBar.tickets }).getAttribute('aria-current'),
    ).toBe('true');
    expect(
      screen.getByRole('link', { name: S.bottomBar.discover }).hasAttribute('aria-current'),
    ).toBe(false);
  });

  it('okunmamış sayısı rozet ve gizli metin; 9’dan fazlası "9+"', () => {
    renderWithProviders(<SiteBottomBar labels={{ ...BAR, unread: '12 okunmamış' }} unread={12} />);
    const link = screen.getByRole('link', { name: /Bildirimler/ });
    expect(link.textContent).toContain('9+');
    expect(link.textContent).toContain('12 okunmamış');
    expect(unreadText(3)).toBe('3');
    expect(unreadText(10)).toBe('9+');
  });
});

describe('SiteBell (üst çubuk zili)', () => {
  it('bağlantı adı sayıyı söyler; sayı yoksa rozet yok', () => {
    const { rerender } = renderWithProviders(
      <SiteBell href="/bildirimler" count={0} label={S.bell.label} />,
    );
    expect(screen.getByRole('link', { name: S.bell.label }).textContent).toBe('');
    rerender(<SiteBell href="/bildirimler" count={4} label="Bildirimler, 4 okunmamış" />);
    expect(screen.getByRole('link', { name: 'Bildirimler, 4 okunmamış' }).textContent).toBe('4');
  });
});

describe('SiteAccountMenu (hesap menüsü)', () => {
  it('avatar düğmesi menüyü açar: kişisel bağlantılar, paneller, çıkış', async () => {
    renderWithProviders(
      <SiteAccountMenu
        name="Ada Yılmaz"
        labels={{
          trigger: S.account.menu,
          profile: S.account.profile,
          clubs: S.account.clubs,
          messages: S.account.messages,
          settings: S.account.settings,
          logout: tr.auth.session.logout,
        }}
        panels={[{ href: '/kulup', label: S.panels.club }]}
      />,
    );
    const trigger = screen.getByRole('button', { name: S.account.menu });
    // Ad içerikten (sr-only), görünür baş harfler süs: aria-label yok (axe label-content-name-mismatch).
    expect(trigger.getAttribute('aria-label')).toBeNull();
    expect(trigger.querySelector('[aria-hidden="true"]')?.textContent).toBe('AY');
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      S.account.profile,
      S.account.clubs,
      S.account.messages,
      S.account.settings,
      S.panels.club,
      tr.auth.session.logout,
    ]);
    expect(within(menu).getByRole('menuitem', { name: S.panels.club }).getAttribute('href')).toBe(
      '/kulup',
    );
    expect(within(menu).getByText('Ada Yılmaz')).toBeTruthy();
  });
});
