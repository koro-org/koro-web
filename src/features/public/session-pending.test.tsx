// @vitest-environment jsdom
import { createTranslator } from 'next-intl';
import { isValidElement, type ReactElement, type ReactNode, Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { PostViewerActions } from '@/features/feed/components/post-viewer-actions';
import { PublicFollowAuthor } from '@/features/feed/components/post-page-parts';
import { OrgActions } from '@/features/follows/components/org-actions';
import { PublicHeader } from '@/features/public/components/public-header';
import { SESSION_PENDING_CLASS } from '@/features/public/components/sign-in-action';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

/**
 * WEB-151: oturum okunurken görünen yedek (`<Suspense>`) oturumlu okuru girişe götürmez; oturumsuz okurun gerçek
 * içeriğinde aynı bağlantılar açıktır. JS kapalı okur yalnız yedeği görür: bağlantı adresiyle yerindedir, sınıf yalnız
 * betik açıkken etkilidir (tarayıcıda `e2e/session-pending.spec.ts`).
 */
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
vi.mock('@/lib/api/server', () => ({ hasSessionCookie: async () => false }));
vi.mock('@/features/auth/server/current-user', () => ({
  getCurrentUser: vi.fn(),
  getOptionalUser: async () => null,
}));
vi.mock('@/features/notifications/server/unread', () => ({ loadUnreadCount: async () => 0 }));
vi.mock('@/features/web-push/components/web-push-sync', () => ({ WebPushSync: () => null }));
vi.mock('@/components/shell/site-logo', () => ({ SiteLogo: () => null }));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({}) }));
vi.mock('@/features/follows/server/relations', () => ({ myOrgRelations: vi.fn() }));
vi.mock('@/features/feed/viewer', () => ({ loadViewerPost: vi.fn() }));

type Boundary = ReactElement<{ fallback: ReactNode; children: ReactNode }>;

const org = { orgId: 'o1', joinable: true, returnPath: '/kulupler/a' };
const HOLES: [string, number, () => Promise<ReactNode> | ReactNode][] = [
  ['OrgActions (sayfa)', 3, () => OrgActions(org)],
  [
    'OrgActions (başlık)',
    2,
    () => OrgActions({ ...org, layout: 'header', more: () => <button type="button">x</button> }),
  ],
  ['OrgActions (kart)', 1, () => OrgActions({ ...org, pageOrgIds: ['o1'] })],
  ['PostViewerActions', 3, () => PostViewerActions({ postId: 'p1', returnPath: '/gonderiler/p1' })],
  [
    'PublicFollowAuthor',
    1,
    () => PublicFollowAuthor({ orgId: 'o1', name: 'A', returnPath: '/gonderiler/p1' }),
  ],
  // Sınır kutusuz sarmalayıcının (`SegmentFrame`, WEB-199) içinde.
  ['PublicHeader', 2, () => PublicHeader().props.children],
];

const pendingSelector = SESSION_PENDING_CLASS.split(' ')
  .map((name) => `.${CSS.escape(name)}`)
  .join('');

async function links(node: ReactNode) {
  const { container, unmount } = renderWithProviders(<>{await resolveServerTree(node)}</>);
  const found = [
    ...container.querySelectorAll<HTMLAnchorElement>('a[href^="/giris"], a[href="/kayit"]'),
  ];
  const state = found.map((a) => [a.getAttribute('href'), a.closest(pendingSelector) !== null]);
  const menu = container.querySelector('[data-slot=more-actions]');
  const result = { state, menuPending: menu ? menu.closest(pendingSelector) !== null : undefined };
  unmount();
  return result;
}

describe('oturum okunurken giriş bağlantıları', () => {
  it.each(HOLES)(
    '%s: yedekte etkisiz, oturumsuz içerikte açık, adresler aynı',
    async (_n, count, hole) => {
      const boundary = (await hole()) as Boundary;
      expect(isValidElement(boundary) && boundary.type).toBe(Suspense);
      const fallback = await links(boundary.props.fallback);
      const content = await links(boundary.props.children);
      expect(fallback.state).toHaveLength(count);
      expect(fallback.state.every(([, pending]) => pending)).toBe(true);
      expect(content.state).toEqual(fallback.state.map(([href]) => [href, false]));
      if (fallback.menuPending !== undefined) {
        expect([fallback.menuPending, content.menuPending]).toEqual([true, false]);
      }
    },
  );

  it('yalnız betik açıkken etkisiz: JS kapalı okurda bağlantı çalışır', () => {
    for (const name of SESSION_PENDING_CLASS.split(' ')) {
      expect(name.startsWith('[@media(scripting:enabled)]:')).toBe(true);
    }
  });
});
