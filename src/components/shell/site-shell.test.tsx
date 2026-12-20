// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTranslator } from 'next-intl';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

const nav = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => nav.pathname,
}));
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { SiteNav } = await import('./site-nav');
const { SiteBottomBar } = await import('./site-bottom-bar');
const { SiteAccountMenu } = await import('./site-account-menu');
const { SiteBell, unreadText } = await import('./site-unread');
const { SiteFooter } = await import('./site-footer');
const { SiteSearchButton } = await import('./site-search');

const S = tr.site;
const ITEMS = [
  { href: '/etkinlikler', label: S.nav.events },
  { href: '/kulupler', label: S.nav.clubs },
  { href: '/biletler', label: S.nav.tickets },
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
    // S1: Biletler dar ekranda da menünün ikinci satırında (gizlenmez); seçili öğede limon nokta sınıfı.
    expect(
      screen.getByRole('link', { name: S.nav.tickets }).closest('li')?.className,
    ).not.toContain('hidden');
    expect(screen.getByRole('link', { name: S.nav.events }).className).toContain(
      'aria-[current]:after:bg-koro-limon',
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
    ).toEqual(['/', '/biletler', '/bildirimler', '/profil']);
    expect(
      within(bar).getByRole('link', { name: S.bottomBar.discover }).getAttribute('aria-current'),
    ).toBe('page');
    expect(bar.className).toContain('md:hidden');
    // Seçili sekme dolu ikon (koro-design `DOLU`), öbürleri çizgili lucide.
    const discover = within(bar).getByRole('link', { name: S.bottomBar.discover });
    expect(discover.querySelector('svg[data-dolu="pusula"]')).toBeTruthy();
    const tickets = within(bar).getByRole('link', { name: S.bottomBar.tickets });
    expect(tickets.querySelector('svg[data-dolu]')).toBeNull();
    expect(tickets.querySelector('svg.lucide')).toBeTruthy();
  });

  it('kulüp sayfasında Keşfet bölüm olarak, bilette Biletler seçili', () => {
    nav.pathname = '/kulupler/robotik';
    const { rerender } = renderWithProviders(<SiteBottomBar labels={BAR} />);
    expect(
      screen.getByRole('link', { name: S.bottomBar.discover }).getAttribute('aria-current'),
    ).toBe('true');
    nav.pathname = '/biletler/1';
    rerender(<SiteBottomBar labels={BAR} />);
    expect(
      screen.getByRole('link', { name: S.bottomBar.tickets }).getAttribute('aria-current'),
    ).toBe('true');
    expect(
      screen.getByRole('link', { name: S.bottomBar.discover }).hasAttribute('aria-current'),
    ).toBe(false);
  });

  it('konuşmada alt çubuk ve payı yok, gelen kutusuna dönünce çubuk geri gelir', () => {
    nav.pathname = '/mesajlar/0190a000-0000-7000-8000-000000000001';
    const { container, rerender } = renderWithProviders(<SiteBottomBar labels={BAR} />);
    expect(container.childElementCount).toBe(0);
    nav.pathname = '/mesajlar';
    rerender(<SiteBottomBar labels={BAR} />);
    expect(screen.getByRole('navigation', { name: S.bottomBar.label })).toBeTruthy();
  });

  it.each([
    ['/mesajlar/talepler/0190a000-0000-7000-8000-000000000001', S.bottomBar.profile],
    ['/kuluplerim', S.bottomBar.profile],
    ['/ayarlar/gizlilik', S.bottomBar.profile],
    ['/profil/ogrenci-dogrulama', S.bottomBar.profile],
    ['/duyurular', S.bottomBar.discover],
    ['/sirketler', S.bottomBar.discover],
    ['/kaynaklar', S.bottomBar.discover],
  ])('%s sayfasında tek seçili sekme: %s (WEB-141)', (pathname, name) => {
    nav.pathname = pathname;
    renderWithProviders(<SiteBottomBar labels={BAR} />);
    const bar = screen.getByRole('navigation', { name: S.bottomBar.label });
    const selected = within(bar)
      .getAllByRole('link')
      .filter((a) => a.hasAttribute('aria-current'));
    expect(selected).toEqual([within(bar).getByRole('link', { name })]);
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
    const link = screen.getByRole('link', { name: 'Bildirimler, 4 okunmamış' });
    expect(link.textContent).toBe('4');
    // Sayaç mor zemin + beyaz yazı (limon/mandalina değil).
    expect(link.querySelector('[aria-hidden="true"]:not(svg)')?.className).toContain('bg-koro-mor');
  });
});

describe('SiteSearchButton (Ara)', () => {
  it('etkinlik listesine gider (arama alanı odaklı, WEB-181); oturumsuzda geniş ekranda yalnız vitrinli sayfada', async () => {
    const { rerender } = renderWithProviders(await SiteSearchButton({ signedIn: false }));
    const link = screen.getByRole('link', { name: S.search.submit });
    expect(link.getAttribute('href')).toBe('/etkinlikler#ara');
    expect(link.className).toContain('lg:hidden');
    expect(link.className).toContain('lg:[body:has([data-koro-vitrin])_&]:inline-flex');
    rerender(await SiteSearchButton({ signedIn: true }));
    expect(screen.getByRole('link', { name: S.search.submit }).className).not.toContain(
      'lg:hidden',
    );
  });
});

describe('SiteFooter (altbilgi)', () => {
  it('işaret + slogan; "Koro" ve "Bilgi" başlıklı iki gezinme, prototipin sırasıyla', async () => {
    renderWithProviders(await SiteFooter());
    expect(screen.getByText(tr.footer.slogan)).toBeTruthy();
    const koro = screen.getByRole('navigation', { name: tr.footer.koro });
    expect(
      within(koro)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      tr.footer.forClubs,
      tr.footer.forCompanies,
      tr.footer.forUniversities,
      tr.footer.products,
    ]);
    // "… için" bağlantıları B34 sayfalarına (WEB-112).
    expect(
      within(koro)
        .getAllByRole('link')
        .slice(0, 3)
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/kulupler-icin', '/sirketler-icin', '/universiteler-icin']);
    const info = screen.getByRole('navigation', { name: tr.footer.info });
    expect(
      within(info)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      tr.footer.resources,
      tr.legal.privacy_notice.title,
      tr.legal.terms_of_use.title,
      tr.footer.security,
    ]);
    expect(screen.getByRole('heading', { level: 2, name: tr.footer.koro })).toBeTruthy();
  });

  it('oturumlu kişisel alanda slogan yok, bağlantılar kalır (WEB-182, metin planı #17)', async () => {
    renderWithProviders(await SiteFooter({ slogan: false }));
    expect(screen.queryByText(tr.footer.slogan)).toBeNull();
    expect(screen.getByRole('link', { name: tr.footer.resources })).toBeTruthy();
  });

  it('legal: yalnız "Hukuki bağlantılar" (üç bağlantı)', async () => {
    renderWithProviders(await SiteFooter({ variant: 'legal' }));
    const nav = screen.getByRole('navigation', { name: tr.footer.legalLabel });
    expect(within(nav).getAllByRole('link')).toHaveLength(3);
    expect(screen.queryByText(tr.footer.slogan)).toBeNull();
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
