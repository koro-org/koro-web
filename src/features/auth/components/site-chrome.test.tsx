// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { MeDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => '/',
}));
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));
vi.mock('@/features/notifications/server/unread', () => ({ loadUnreadCount: async () => 12 }));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/features/web-push/components/web-push-sync', () => ({ WebPushSync: () => null }));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({ KORO_SERVICE_WORKER: false }) }));

const { SiteHeaderFor, SignInLinks, SiteAccount } = await import('./site-chrome');
const { SiteSearch, SiteSearchButton } = await import('@/components/shell/site-search');
const { ThemeMenu } = await import('@/features/theme/theme-menu');

const S = tr.site;
const ME: Pick<
  MeDTO,
  'user_id' | 'first_name' | 'last_name' | 'memberships' | 'platform_roles' | 'student'
> = {
  user_id: '0190a000-0000-7000-8000-0000000000a1',
  first_name: 'Ada',
  last_name: 'Yılmaz',
  memberships: [{ org_id: 'o1', org_kind: 'club', role: 'club_admin' }],
  platform_roles: [],
  student: { status: 'verified', university_name: 'Örnek Üniversitesi' },
};

type BarProps = {
  nav: ReactElement<{ items: { label: string }[] }>;
  search?: ReactElement;
  end: ReactElement<{ children: ReactElement<{ signedIn?: boolean }>[] }>;
  signedIn: boolean;
};

/** Sağ ucun parçaları: Ara düğmesi + giriş bağlantıları ya da hesap parçası (WEB-107, S1). */
const endTypes = (props: BarProps) => props.end.props.children.map((child) => child.type);

async function bar(me: typeof ME | null) {
  return ((await SiteHeaderFor({ me })) as ReactElement<BarProps>).props;
}

describe('SiteHeaderFor (07 §3.1 üst menü)', () => {
  it('oturum kapalı: Etkinlikler · Kulüpler · Üniversiteler (Şirketler, Panel, Ürünlerimiz yok), giriş bağlantıları', async () => {
    const props = await bar(null);
    expect(props.nav.props.items.map((i) => i.label)).toEqual([
      S.nav.events,
      S.nav.clubs,
      S.nav.universities,
    ]);
    expect(endTypes(props)).toEqual([SiteSearchButton, ThemeMenu, SignInLinks]);
    expect(props.end.props.children[0]!.props.signedIn).toBe(false);
    // Arama kutusu yalnız oturumsuz çubukta.
    expect(props.search?.type).toBe(SiteSearch);
    expect(props.signedIn).toBe(false);
  });

  it('oturum açık: Etkinlikler · Kulüpler · Biletler, hesap parçası', async () => {
    const props = await bar(ME);
    expect(props.nav.props.items.map((i) => i.label)).toEqual([
      S.nav.events,
      S.nav.clubs,
      S.nav.tickets,
    ]);
    expect(endTypes(props)).toEqual([SiteSearchButton, ThemeMenu, SiteAccount]);
    expect(props.search).toBeUndefined();
    expect(props.signedIn).toBe(true);
  });
});

describe('SignInLinks', () => {
  it('Giriş yap ve Hesap oluştur (1024 px altında gizli)', async () => {
    renderWithProviders((await SignInLinks()) as ReactElement);
    expect(screen.getByRole('link', { name: S.account.register }).className).toContain(
      'max-lg:hidden',
    );
    expect(screen.getByRole('link', { name: S.account.signIn }).getAttribute('href')).toBe(
      '/giris',
    );
    expect(screen.getByRole('link', { name: 'Hesap oluştur' }).getAttribute('href')).toBe('/kayit');
  });
});

describe('SiteAccount', () => {
  it('zil okunmamış sayısını adında söyler, hesap menüsü düğmesi', async () => {
    renderWithProviders((await SiteAccount({ me: ME })) as ReactElement<{ children: ReactNode }>);
    expect(
      screen.getByRole('link', { name: 'Bildirimler, 9+ okunmamış' }).getAttribute('href'),
    ).toBe('/bildirimler');
    const account = screen.getByRole('button', { name: S.account.menu });
    expect(account.getAttribute('aria-label')).toBeNull();
    expect(account.querySelector('[aria-hidden="true"]')?.textContent).toBe('AY');
    // Adın altında üniversite (BE-242).
    await userEvent.setup().click(account);
    expect(await screen.findByText('Örnek Üniversitesi')).toBeTruthy();
  });
});
