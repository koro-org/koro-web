// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import type { PanelNav } from './panel-nav';

const nav = vi.hoisted(() => ({
  pathname: '/admin/moderasyon/sikayetler',
  search: '',
  push: vi.fn(),
}));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push, replace: vi.fn(), refresh: vi.fn() }),
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(nav.search) }));

const { PanelShell } = await import('./panel-shell');

const NAV: PanelNav = {
  groups: [
    {
      key: 'home',
      items: [
        { key: 'overview', href: '/admin', label: 'Genel bakış', icon: 'dashboard', exact: true },
      ],
    },
    {
      key: 'queues',
      label: 'Kuyruklar',
      items: [
        {
          key: 'moderation',
          href: '/admin/moderasyon/inceleme',
          label: 'Moderasyon',
          icon: 'shieldAlert',
          count: { value: 24, alert: true },
          tabs: [
            { key: 'review', href: '/admin/moderasyon/inceleme', label: 'İnceleme' },
            { key: 'reports', href: '/admin/moderasyon/sikayetler', label: 'Şikâyetler' },
          ],
        },
        { key: 'offerings', href: '/admin/katalog/teklifler', label: 'Teklifler', icon: 'tags' },
      ],
    },
  ],
  footer: [
    { key: 'settings', href: '/admin/platform-rolleri', label: 'Ayarlar', icon: 'settings' },
  ],
};

function ui() {
  return (
    <PanelShell
      nav={NAV}
      brand={<span>Yönetim</span>}
      userMenu={<span>Ada</span>}
      actions={[{ key: 'newClub', href: '/admin/kulupler/yeni', label: 'Kulüp ekle' }]}
    >
      <main id="main">
        <h1>Şikâyetler</h1>
      </main>
    </PanelShell>
  );
}

beforeAll(() => {
  // cmdk ve Radix'in jsdom'da olmayan tarayıcı API'leri.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
});

beforeEach(() => {
  nav.pathname = '/admin/moderasyon/sikayetler';
  nav.search = '';
  nav.push.mockReset();
  document.cookie = 'koro_panel_menu=; path=/; max-age=0';
});

describe('PanelShell', () => {
  it('panel yoğunluğu, tek "Panel menüsü", grup başlığı, etkin öğe ve sayaç', () => {
    const { container } = renderWithProviders(ui());
    expect(container.querySelector('[data-density="panel"]')).not.toBeNull();
    const menu = screen.getByRole('navigation', { name: 'Panel menüsü' });
    expect(within(menu).getByRole('list', { name: 'Kuyruklar' })).toBeTruthy();
    const moderation = within(menu).getByRole('link', { name: /Moderasyon/ });
    expect(moderation.getAttribute('aria-current')).toBe('true');
    expect(moderation.textContent).toContain('24');
    expect(within(menu).getByRole('link', { name: 'Teklifler' }).hasAttribute('aria-current')).toBe(
      false,
    );
    expect(within(menu).getByRole('link', { name: 'Ayarlar' })).toBeTruthy();
  });

  it('sekme sayfasında öğenin sekme şeridi ve konum; alt ayrıntı sayfasında şerit yok', () => {
    const { unmount } = renderWithProviders(ui());
    const tabs = screen.getByRole('navigation', { name: 'Moderasyon' });
    expect(
      within(tabs).getByRole('link', { name: 'Şikâyetler' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByRole('banner').textContent).toContain('Şikâyetler');
    unmount();
    nav.pathname = '/admin/moderasyon/sikayetler/123';
    renderWithProviders(ui());
    expect(screen.queryByRole('navigation', { name: 'Moderasyon' })).toBeNull();
  });

  it('sekmesi olmayan sayfa (sepet): öğe etkin, konumda adı var, sekme şeridi yok (WEB-142)', () => {
    const sponsorship: PanelNav = {
      groups: [
        {
          key: 'main',
          items: [
            {
              key: 'sponsorship',
              href: '/sirket/1/teklifler',
              label: 'Sponsorluk',
              icon: 'package',
              tabs: [
                { key: 'catalog', href: '/sirket/1/teklifler', label: 'Paketler' },
                { key: 'orders', href: '/sirket/1/siparisler', label: 'Siparişler' },
              ],
              pages: [{ key: 'cart', href: '/sirket/1/sepet', label: 'Sepet' }],
            },
          ],
        },
      ],
    };
    nav.pathname = '/sirket/1/sepet';
    renderWithProviders(
      <PanelShell nav={sponsorship} brand={null} userMenu={null}>
        <main id="main" />
      </PanelShell>,
    );
    expect(screen.getByRole('banner').textContent).toContain('Sponsorluk/Sepet');
    expect(screen.getByRole('link', { name: 'Sponsorluk', current: true })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Sponsorluk' })).toBeNull();
  });

  it('panelden açılan diyalog <body>’ye taşınsa da panel yoğunluğunda (WEB-142)', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: /^Ara/ }));
    expect((await screen.findByRole('dialog')).getAttribute('data-density')).toBe('panel');
  });

  it('aynı yolda sorgulu sekme seçiliyken şeritte o sekme işaretli (WEB-096 "Bekleyen")', () => {
    const members: PanelNav = {
      groups: [
        {
          key: 'main',
          items: [
            {
              key: 'members',
              href: '/kulup/k/uyeler',
              label: 'Üyeler',
              icon: 'users',
              tabs: [
                { key: 'all', href: '/kulup/k/uyeler', label: 'Tümü' },
                { key: 'pending', href: '/kulup/k/uyeler?durum=pending', label: 'Bekleyen' },
              ],
            },
          ],
        },
      ],
    };
    const shell = () => (
      <PanelShell nav={members} brand={<span>Kulüp</span>} userMenu={<span>Ada</span>}>
        <main id="main">
          <h1>Üyeler</h1>
        </main>
      </PanelShell>
    );
    nav.pathname = '/kulup/k/uyeler';
    nav.search = 'durum=pending';
    const { unmount } = renderWithProviders(shell());
    const strip = screen.getByRole('navigation', { name: 'Üyeler' });
    expect(within(strip).getByRole('link', { name: 'Bekleyen' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(strip).getByRole('link', { name: 'Tümü' }).hasAttribute('aria-current')).toBe(
      false,
    );
    unmount();
    nav.search = '';
    renderWithProviders(shell());
    expect(
      within(screen.getByRole('navigation', { name: 'Üyeler' }))
        .getByRole('link', { name: 'Tümü' })
        .getAttribute('aria-current'),
    ).toBe('page');
  });

  it('Ctrl+K paleti açar; sayfa ve eylemler listelenir, Enter seçili sayfaya gider', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Komut paleti' });
    expect(within(dialog).getByText('Kulüp ekle')).toBeTruthy();
    await user.keyboard('teklif');
    expect(within(dialog).queryByText('Genel bakış')).toBeNull();
    await user.keyboard('{Enter}');
    expect(nav.push).toHaveBeenCalledWith('/admin/katalog/teklifler');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"Ara" düğmesi de paleti açar; Esc kapatır', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: /Ara/ }));
    expect(await screen.findByRole('dialog', { name: 'Komut paleti' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dar ekran "Menü" düğmesi menüyü yan panelde açar; bağlantı seçilince kapanır', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: 'Menü' }));
    const sheet = await screen.findByRole('dialog', { name: 'Menü' });
    const link = within(sheet).getByRole('link', { name: 'Teklifler' });
    await user.click(link);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('daraltma tercihi çereze yazılır ve kabuğa yansır', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(ui());
    const root = container.querySelector('[data-density="panel"]')!;
    expect(root.getAttribute('data-collapsed')).toBe('false');
    await user.click(screen.getByRole('button', { name: 'Menüyü daralt' }));
    expect(root.getAttribute('data-collapsed')).toBe('true');
    expect(document.cookie).toContain('koro_panel_menu=dar');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Menüyü genişlet' }));
    });
    expect(root.getAttribute('data-collapsed')).toBe('false');
  });
});
