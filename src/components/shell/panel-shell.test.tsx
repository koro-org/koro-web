// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { panelMenuCookies, parsePanelMenuCookie } from './panel-menu';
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
const { PanelBaslik } = await import('@/components/koro/panel/panel-p2');
const { PanelDurum } = await import('@/components/koro/panel/panel-durum');
const { PanelRotaHatasi } = await import('@/components/koro/panel/rota-hatasi');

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
        {
          key: 'offerings',
          href: '/admin/katalog/teklifler',
          label: 'Teklifler',
          icon: 'tags',
          count: { value: 3, label: '3 teklif seni bekliyor' },
        },
      ],
    },
  ],
  footer: [
    { key: 'settings', href: '/admin/platform-rolleri', label: 'Ayarlar', icon: 'settings' },
  ],
};

function ui(collapsed?: boolean) {
  return (
    <PanelShell
      collapsed={collapsed}
      nav={NAV}
      brand={<span>Yönetim</span>}
      userMenu={<span>Ada</span>}
      actions={[{ key: 'newClub', href: '/admin/kulupler/yeni', label: 'Kulüp ekle' }]}
    >
      <main id="main">
        <PanelBaslik>Şikâyet listesi</PanelBaslik>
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
    // Etiketli sayaç yalnız etiketiyle okunur.
    expect(
      within(menu)
        .getByRole('link', { name: /^Teklifler ?3 teklif seni bekliyor$/ })
        .hasAttribute('aria-current'),
    ).toBe(false);
    expect(within(menu).getByRole('link', { name: 'Ayarlar' })).toBeTruthy();
  });

  it('sekme sayfasında ve ayrıntısında öğenin sekme şeridi ve konum (WEB-196)', () => {
    const { unmount } = renderWithProviders(ui());
    const tabs = screen.getByRole('navigation', { name: 'Moderasyon' });
    expect(
      within(tabs).getByRole('link', { name: 'Şikâyetler' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByRole('banner').textContent).toContain('Şikâyetler');
    unmount();
    nav.pathname = '/admin/moderasyon/sikayetler/123';
    renderWithProviders(ui());
    // Ayrıntıda seçili sekme sayfanın kendisi değil, üstüdür: `true`.
    expect(
      within(screen.getByRole('navigation', { name: 'Moderasyon' }))
        .getByRole('link', { name: 'Şikâyetler' })
        .getAttribute('aria-current'),
    ).toBe('true');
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

  it('bölüm başlığı (WEB-166): sekme sayfasında h1 bölümün adı, şerit başlığın altında; öteki sayfada kendi adı', () => {
    const company: PanelNav = {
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
              standalone: ['/sirket/1/teklifler/yeni'],
            },
            {
              key: 'discovery',
              href: '/sirket/1/kesif',
              label: 'Keşif (Askıda)',
              title: 'Keşif',
              icon: 'compass',
              suspended: true,
              tabs: [
                { key: 'discovery', href: '/sirket/1/kesif', label: 'Profiller' },
                {
                  key: 'contactRequests',
                  href: '/sirket/1/kesif/iletisim-talepleri',
                  label: 'İletişim talepleri',
                },
              ],
            },
            { key: 'messages', href: '/sirket/1/konusmalar', label: 'Mesajlar', icon: 'messages' },
          ],
        },
      ],
    };
    const shell = (title?: string) => (
      <PanelShell nav={company} brand={null} userMenu={null}>
        <main id="main">
          <PanelBaslik sag={<button type="button">Sipariş ver</button>}>{title}</PanelBaslik>
          <p>İçerik</p>
        </main>
      </PanelShell>
    );
    nav.pathname = '/sirket/1/siparisler';
    const { unmount } = renderWithProviders(shell('Siparişler'));
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1 }).textContent).toBe('Sponsorluk');
    // Sayfanın eylemi başlık satırında kalır; şerit başlığın hemen altında (main'in içinde).
    expect(within(main).getByRole('button', { name: 'Sipariş ver' })).toBeTruthy();
    const strip = within(main).getByRole('navigation', { name: 'Sponsorluk' });
    expect(
      within(strip).getByRole('link', { name: 'Siparişler' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getAllByRole('navigation', { name: 'Sponsorluk' })).toHaveLength(1);
    const order = main.querySelector('h1')!.compareDocumentPosition(strip);
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    unmount();

    // Askıdaki bölüm: başlık askı eki olmadan öğenin adı.
    nav.pathname = '/sirket/1/kesif/iletisim-talepleri';
    const suspended = renderWithProviders(shell('İletişim talepleri'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Keşif');
    suspended.unmount();

    // Ayrıntı sayfası (WEB-196): bölüm adı ve şerit yerinde, tek h1 kaydın adı ve şeridin altında; eylem kaydın.
    nav.pathname = '/sirket/1/siparisler/42';
    const detail = renderWithProviders(shell('Sipariş 42'));
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Sipariş 42');
    const detailStrip = screen.getByRole('navigation', { name: 'Sponsorluk' });
    const frame = detail.container.querySelector('[data-slot="bolum-basligi"]')!;
    expect(frame.querySelector('[data-slot="bolum-adi"]')?.textContent).toBe('Sponsorluk');
    expect(frame.contains(detailStrip)).toBe(true);
    expect(frame.contains(screen.getByRole('button', { name: 'Sipariş ver' }))).toBe(false);
    expect(detailStrip.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    detail.unmount();
    // Yönetim paneli (gruplu menü): ayrıntıda şerit yok, karar ilk ekranda kalır.
    const admin = renderWithProviders(
      <PanelShell
        nav={{ ...company, grouped: { homeTitle: '', search: 'Menüde ara', pages: [] } }}
        brand={null}
        userMenu={null}
      >
        <main id="main">
          <PanelBaslik>Sipariş 42</PanelBaslik>
        </main>
      </PanelShell>,
    );
    expect(within(screen.getByRole('main')).queryByRole('navigation')).toBeNull();
    admin.unmount();
    // Oluşturma formu (`standalone`) ve tek sayfalık öğe: sayfanın kendi başlığı, şerit yok.
    nav.pathname = '/sirket/1/teklifler/yeni';
    const form = renderWithProviders(shell('Yeni paket'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yeni paket');
    expect(screen.queryByRole('navigation', { name: 'Sponsorluk' })).toBeNull();
    form.unmount();
    nav.pathname = '/sirket/1/konusmalar';
    const messages = renderWithProviders(shell('Mesajlar'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mesajlar');
    messages.unmount();

    // Yükleniyor hâli (başlıksız): sekme sayfasında bölüm başlığı ve şerit; ayrıntıda aynı şerit, h1 kayıt gelince.
    nav.pathname = '/sirket/1/teklifler';
    const loading = renderWithProviders(shell());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sponsorluk');
    expect(screen.getByRole('navigation', { name: 'Sponsorluk' })).toBeTruthy();
    loading.unmount();
    nav.pathname = '/sirket/1/siparisler/42';
    const empty = renderWithProviders(shell());
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Sponsorluk' })).toBeTruthy();
    empty.unmount();
  });

  /** DOM sırası: h1 → sekme şeridi → `after`. */
  function expectFrame(name: string, tab: string, after: HTMLElement) {
    const main = screen.getByRole('main');
    const heading = within(main).getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe(name);
    const strips = screen.getAllByRole('navigation', { name });
    expect(strips).toHaveLength(1);
    const strip = strips[0]!;
    expect(within(strip).getByRole('link', { name: tab }).getAttribute('aria-current')).toBe(
      'page',
    );
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(heading, strip)).toBe(true);
    expect(follows(strip, after)).toBe(true);
  }

  it('dolu, erişim yok, hata ve yükleniyor hâlleri aynı çerçevede: başlık → sekmeler → içerik (WEB-193)', () => {
    const states: [string, ReactNode, () => HTMLElement][] = [
      [
        'dolu',
        <main id="main" key="dolu">
          <PanelBaslik>Şikâyet listesi</PanelBaslik>
          <p>Liste</p>
        </main>,
        () => screen.getByText('Liste'),
      ],
      [
        'erişim yok',
        <PanelDurum key="yok" title="Bu sayfaya erişimin yok" body="Neden" />,
        () => screen.getByRole('heading', { level: 2, name: 'Bu sayfaya erişimin yok' }),
      ],
      [
        'hata',
        <PanelRotaHatasi key="hata" error={new Error('x')} reset={vi.fn()} />,
        () => screen.getByRole('alert'),
      ],
      [
        'yükleniyor',
        <main id="main" key="bekle">
          <PanelBaslik />
          <p>Yükleniyor</p>
        </main>,
        () => screen.getByText('Yükleniyor'),
      ],
    ];
    for (const [, state, after] of states) {
      const { unmount } = renderWithProviders(
        <PanelShell nav={NAV} brand={null} userMenu={null}>
          {state}
        </PanelShell>,
      );
      expectFrame('Moderasyon', 'Şikâyetler', after());
      unmount();
    }
  });

  it('ayrıntı adresinde durumun kendisi h1 (şeridin altında), tek sayfalık öğede h1 öğenin adı (WEB-193)', () => {
    const shell = () => (
      <PanelShell nav={NAV} brand={null} userMenu={null}>
        <PanelDurum title="Bu sayfa yok." body="Adres yanlış olabilir." icon="yok" />
      </PanelShell>
    );
    nav.pathname = '/admin/moderasyon/sikayetler/123';
    const { unmount } = renderWithProviders(shell());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bu sayfa yok.');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Moderasyon' })).toBeTruthy();
    unmount();
    nav.pathname = '/admin/katalog/teklifler';
    renderWithProviders(shell());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teklifler');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Bu sayfa yok.');
  });

  it('sekmenin ikinci görünümü (`match`; Haklar | Kullanım) da bölüm başlığı ve şeritle çizilir', () => {
    const company: PanelNav = {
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
                {
                  key: 'entitlements',
                  href: '/sirket/1/haklar',
                  label: 'Haklar',
                  match: ['/sirket/1/haklar/kullanim'],
                },
              ],
            },
          ],
        },
      ],
    };
    nav.pathname = '/sirket/1/haklar/kullanim';
    renderWithProviders(
      <PanelShell nav={company} brand={null} userMenu={null}>
        <main id="main">
          <PanelBaslik>Haklar</PanelBaslik>
          <p>Kayıtlar</p>
        </main>
      </PanelShell>,
    );
    expectFrame('Sponsorluk', 'Haklar', screen.getByText('Kayıtlar'));
  });

  it('panelden açılan diyalog <body>’ye taşınsa da panel yoğunluğunda (WEB-142)', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: /^Ara/ }));
    expect((await screen.findByRole('dialog')).getAttribute('data-density')).toBe('panel');
  });

  it('bölümle aynı adlı ilk sekme şeritte "Tümü"; konum ve ⌘K bölümün adını gösterir (WEB-200)', async () => {
    const posts: PanelNav = {
      groups: [
        {
          key: 'main',
          items: [
            {
              key: 'posts',
              href: '/sirket/1/duyurular',
              label: 'Duyurular',
              icon: 'megaphone',
              tabs: [
                { key: 'companyPosts', href: '/sirket/1/duyurular', label: 'Duyurular' },
                { key: 'segments', href: '/sirket/1/duyurular/kitleler', label: 'Kitleler' },
              ],
            },
          ],
        },
      ],
    };
    nav.pathname = '/sirket/1/duyurular';
    const user = userEvent.setup();
    renderWithProviders(
      <PanelShell nav={posts} brand={null} userMenu={null}>
        <main id="main">
          <PanelBaslik>Duyurular</PanelBaslik>
        </main>
      </PanelShell>,
    );
    const strip = screen.getByRole('navigation', { name: 'Duyurular' });
    expect(
      within(strip)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Tümü', 'Kitleler']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Duyurular');
    expect(within(screen.getByRole('banner')).queryByText('Tümü')).toBeNull();
    expect(within(screen.getByRole('banner')).getByText('Duyurular')).toBeTruthy();
    await user.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Hızlı arama' });
    expect(within(dialog).getAllByRole('option')[0]!.textContent).toBe('Duyurular');
    expect(within(dialog).queryByText('Tümü')).toBeNull();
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
          <PanelBaslik>Üyeler</PanelBaslik>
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
    const dialog = await screen.findByRole('dialog', { name: 'Hızlı arama' });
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
    expect(await screen.findByRole('dialog', { name: 'Hızlı arama' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dar ekran "Menü" düğmesi menüyü yan panelde açar; bağlantı seçilince kapanır', async () => {
    const user = userEvent.setup();
    renderWithProviders(ui());
    await user.click(screen.getByRole('button', { name: 'Menü' }));
    const sheet = await screen.findByRole('dialog', { name: 'Menü' });
    const link = within(sheet).getByRole('link', { name: /^Teklifler/ });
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

  it('sunucu menüyü isteğin çerezindeki genişlikte çizer (WEB-214)', () => {
    const html = (collapsed: boolean) =>
      renderToString(
        <NextIntlClientProvider locale="tr" messages={tr} timeZone="Europe/Istanbul">
          {ui(collapsed)}
        </NextIntlClientProvider>,
      );
    expect(html(true)).toContain('data-collapsed="true"');
    expect(html(false)).toContain('data-collapsed="false"');
  });

  it('tercih çerezi: yalnız kendi adı ve değeri okunur, geniş menü çerezi siler', () => {
    expect(parsePanelMenuCookie('a=1; koro_panel_menu=dar; b=2')).toBe(true);
    for (const secure of [true, false]) {
      expect(parsePanelMenuCookie(panelMenuCookies(true, secure)[0]!.split(';')[0])).toBe(true);
    }
    for (const other of [
      null,
      undefined,
      '',
      'koro_panel_menu=',
      'koro_panel_menu=darr',
      'x_koro_panel_menu=dar',
      'a=koro_panel_menu=dar',
    ]) {
      expect(parsePanelMenuCookie(other), String(other)).toBe(false);
    }
    expect(panelMenuCookies(true, true)[0]).toBe(
      '__Host-koro_panel_menu=dar; Max-Age=31536000; Path=/; SameSite=Lax; Secure',
    );
    expect(panelMenuCookies(false, true).every((line) => line.includes('Max-Age=0'))).toBe(true);
  });
});
