// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ComponentType, ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListServicesUrl } from '@/lib/api/generated/endpoints/catalog/catalog';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { ADMIN_ACTIONS, type AdminAction, PLATFORM_ROLES } from './roles';

/**
 * Go'nun sunucuda reddedeceği bir okuması olmayan yönetim sayfaları (WEB-207): rolü yetmeyen hesap boş form değil,
 * öteki yönetim sayfalarındaki "Bu sayfaya erişimin yok" ekranını görür. Karar Go'da; burada yalnız ileti. Her sayfanın
 * kapıdan geçtiğini `kvkk.test.ts` tarar.
 */
const { me, read } = vi.hoisted(() => ({
  me: { user_id: 'u1', platform_roles: [] as string[], mfa_enabled: true, memberships: [] },
  read: vi.fn(),
}));
let locale: 'tr' | 'en' = 'tr';
vi.mock('server-only', () => ({}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: async () => me }));
vi.mock('@/features/profile/catalog', () => ({ loadUniversityCatalog: async () => [] }));
vi.mock('@/i18n/server', () => ({ initLocale: async () => locale }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getLocale: async () => locale,
  getMessages: async () => (locale === 'en' ? en : tr),
  getFormatter: async () => createFormatter({ locale, timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({
      locale,
      messages: locale === 'en' ? en : tr,
      namespace: namespace as never,
    }),
}));

type AdminPageModule = { default: ComponentType<{ params: Promise<{ locale: string }> }> };

/** Sayfa → onu açan eylem (menüyle aynı ipucu tablosu). */
const FORM_PAGES: [name: string, action: AdminAction, load: () => Promise<unknown>][] = [
  ['kullanicilar', 'userSearch', () => import('@/app/[locale]/(admin)/admin/kullanicilar/page')],
  ['denetim', 'auditList', () => import('@/app/[locale]/(admin)/admin/denetim/page')],
  [
    'eposta-bastirma',
    'emailSuppressions',
    () => import('@/app/[locale]/(admin)/admin/eposta-bastirma/page'),
  ],
  ['kulupler/yeni', 'clubManage', () => import('@/app/[locale]/(admin)/admin/kulupler/yeni/page')],
  [
    'kvkk/basvurular/yeni',
    'dsrManage',
    () => import('@/app/[locale]/(admin)/admin/kvkk/basvurular/yeni/page'),
  ],
  [
    'kvkk/ihlaller/yeni',
    'breachManage',
    () => import('@/app/[locale]/(admin)/admin/kvkk/ihlaller/yeni/page'),
  ],
  [
    'finans/yasal-taraflar/yeni',
    'legalPartyManage',
    () => import('@/app/[locale]/(admin)/admin/finans/yasal-taraflar/yeni/page'),
  ],
  [
    'katalog/hizmetler',
    'serviceManage',
    () => import('@/app/[locale]/(admin)/admin/katalog/hizmetler/page'),
  ],
];

async function draw(load: () => Promise<unknown>, roles: string[]) {
  me.platform_roles = roles;
  const { default: Page } = (await load()) as AdminPageModule;
  const tree = await resolveServerTree(<Page params={Promise.resolve({ locale })} />);
  return renderWithProviders(tree as ReactElement, { locale });
}

beforeEach(() => {
  locale = 'tr';
  read.mockReset().mockImplementation(async (path: string) => {
    if (path === getListServicesUrl()) return { status: 200, data: { items: [] } };
    throw new Error(path);
  });
});

describe.each(FORM_PAGES)('/admin/%s', (_, action, load) => {
  it.each(['tr', 'en'] as const)(
    'platform rolü yok: erişim ekranı, form ve okuma yok (%s)',
    async (l) => {
      locale = l;
      const t = (l === 'tr' ? tr : en).admin.forbidden;
      const { container } = await draw(load, []);
      expect(screen.getByRole('heading', { name: t.title })).toBeTruthy();
      expect(screen.getByText(t.noRole)).toBeTruthy();
      expect(container.querySelector('form, input, button')).toBeNull();
      expect(read).not.toHaveBeenCalled();
    },
  );

  it.each(PLATFORM_ROLES)('%s: menüdeki ipucuyla aynı karar', async (role) => {
    const { container } = await draw(load, [role]);
    const allowed = (ADMIN_ACTIONS[action] as readonly string[]).includes(role);
    const forbidden = tr.admin.forbidden;
    expect(screen.queryByRole('heading', { name: forbidden.title }) === null).toBe(allowed);
    expect(screen.queryByText(forbidden.body) === null).toBe(allowed);
    expect(container.querySelector('form') !== null).toBe(allowed);
  });
});
