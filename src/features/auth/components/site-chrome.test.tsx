// @vitest-environment jsdom
import { screen } from '@testing-library/react';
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

const S = tr.site;
const ME: Pick<MeDTO, 'user_id' | 'first_name' | 'last_name' | 'memberships' | 'platform_roles'> = {
  user_id: '0190a000-0000-7000-8000-0000000000a1',
  first_name: 'Ada',
  last_name: 'Yılmaz',
  memberships: [{ org_id: 'o1', org_kind: 'club', role: 'club_admin' }],
  platform_roles: [],
};

type BarProps = { nav: ReactElement<{ items: { label: string }[] }>; end: ReactElement };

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
    expect(props.end.type).toBe(SignInLinks);
  });

  it('oturum açık: Etkinlikler · Kulüpler · Biletler, hesap parçası', async () => {
    const props = await bar(ME);
    expect(props.nav.props.items.map((i) => i.label)).toEqual([
      S.nav.events,
      S.nav.clubs,
      S.nav.tickets,
    ]);
    expect(props.end.type).toBe(SiteAccount);
  });
});

describe('SignInLinks', () => {
  it('Giriş yap ve tek birincil Kayıt ol', async () => {
    renderWithProviders((await SignInLinks()) as ReactElement);
    expect(screen.getByRole('link', { name: S.account.signIn }).getAttribute('href')).toBe(
      '/giris',
    );
    expect(screen.getByRole('link', { name: S.account.register }).getAttribute('href')).toBe(
      '/kayit',
    );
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
  });
});
