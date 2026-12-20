// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetFeedMockHandler } from '@/lib/api/generated/endpoints/feed/feed.msw';
import tr from '@/messages/tr.json';
import { publicPost } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
const redirects = vi.hoisted(() => [] as { href: string; locale: string }[]);
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('@/i18n/navigation', async () => {
  const { navigationMock } = await import('@/test/navigation-mock');
  type Href = string | { pathname: string; query?: Record<string, string> };
  return {
    ...navigationMock,
    // Sekme ve sonraki sayfa bağlantıları: nesne href'i adrese çevrilir, aria-current korunur.
    Link: ({ href, children, ...rest }: { href: Href; children: ReactNode }) => (
      <a
        href={
          typeof href === 'string'
            ? href
            : `${href.pathname}?${new URLSearchParams(href.query).toString()}`
        }
        {...rest}
      >
        {children}
      </a>
    ),
    redirect: (target: { href: string; locale: string }) => {
      redirects.push(target);
      throw new Error('NEXT_REDIRECT');
    },
  };
});
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getLocale: async () => 'tr',
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { canonicalKinds, KIND_FILTERS, kindsOf, MAX_KINDS, POST_KINDS, readKindFilter } =
  await import('./kinds');
const { kindHref } = await import('./components/kind-nav');
const { PostArticle } = await import('./components/post-list');
// "Senin için fırsatlar" şeridi ayrı okuma; bu testler yalnız akışın tür süzgecini sınar.
vi.mock('./components/opportunity-strip', () => ({ OpportunityStrip: () => null }));
const { default: FeedPage } = await import('@/app/[locale]/(app)/duyurular/(liste)/page');

const K = tr.feed.kinds;
const params = Promise.resolve({ locale: 'tr' });

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
  redirects.length = 0;
});

describe('duyuru başlığı ve içeriği', () => {
  const text = 'Bahar şenliği başvuruları cuma günü kapanıyor.';
  function post(title: string, marks: object[] = []) {
    return publicPost({
      title,
      body_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text, marks }] }],
      },
    });
  }

  it.each([text, 'Bahar şenliği başvuruları cuma...'])(
    'aynı metin bir kez ve eksiksiz bağlantı olarak görünür: %s',
    async (title) => {
      renderWithProviders(await PostArticle({ post: post(title), link: true }));
      const heading = screen.getByRole('heading', { name: text });
      expect(within(heading).getByRole('link', { name: text })).toBeTruthy();
      expect(screen.getAllByText(text)).toHaveLength(1);
    },
  );

  it.each(['Bahar şenliği', 'Bahar şenliği…', 'Bahar şenliği tarihleri değişti...'])(
    'özgün veya belirsiz başlık ve gövde korunur: %s',
    async (title) => {
      renderWithProviders(await PostArticle({ post: post(title), headingLevel: 1 }));
      expect(screen.getByRole('heading', { name: title, level: 1 })).toBeTruthy();
      expect(screen.getByText(text)).toBeTruthy();
    },
  );

  it('aynı metin bir bağlantıysa gövdeyi korur', async () => {
    const href = 'https://example.org/etkinlik';
    renderWithProviders(
      await PostArticle({ post: post(text, [{ type: 'link', attrs: { href } }]), headingLevel: 1 }),
    );
    expect(screen.getByRole('heading', { name: text, level: 1 })).toBeTruthy();
    expect(screen.getByRole('link', { name: text }).getAttribute('href')).toBe(href);
  });
});

describe('tür süzgeci (saf)', () => {
  it('her sözleşme türü tam bir sekmede', () => {
    const all = Object.values(KIND_FILTERS).flatMap((f) => [...f.kinds]);
    expect([...all].sort()).toEqual([...POST_KINDS].sort());
    expect(POST_KINDS.length).toBeLessThanOrEqual(MAX_KINDS);
  });

  it('kanonik küme: tekrar yok, sözleşme sırası, aynı küme farklı sırada aynı sonuç', () => {
    expect(canonicalKinds(['image', 'text', 'image'])).toEqual(['text', 'image']);
    expect(canonicalKinds(['opportunity_call', 'text'])).toEqual(
      canonicalKinds(['text', 'opportunity_call']),
    );
    expect(canonicalKinds(['bilinmeyen'])).toEqual([]);
  });

  it('adres değeri: bilinmeyen/boş değer süzgeçsiz; dizide ilki', () => {
    expect(readKindFilter('firsat')).toBe('firsat');
    expect(readKindFilter(['etkinlik', 'firsat'])).toBe('etkinlik');
    expect(readKindFilter('opportunity_call')).toBeUndefined();
    expect(readKindFilter('')).toBeUndefined();
    expect(readKindFilter(undefined)).toBeUndefined();
    expect(kindsOf('gonderi')).toEqual(['text', 'image']);
    expect(kindsOf(undefined)).toBeUndefined();
  });

  it('sekme bağlantısı diğer süzgeçleri korur, imleci taşımaz', () => {
    expect(kindHref('/duyurular', 'firsat', { takip: '1' })).toBe('/duyurular?takip=1&tur=firsat');
    expect(kindHref('/duyurular', undefined, { takip: '1' })).toBe('/duyurular?takip=1');
    expect(kindHref('/duyurular', undefined)).toBe('/duyurular');
  });
});

async function openFeed(search: Record<string, string>) {
  const tree = await FeedPage({ params, searchParams: Promise.resolve(search) });
  return renderWithProviders((await resolveServerTree(tree)) as ReactElement);
}

describe('/duyurular tür sekmeleri', () => {
  it('çip Go’ya kanonik tür kümesini ve takip akışını gönderir; sonraki sayfa süzgeci taşır', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getGetFeedMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return { items: [publicPost()], next_cursor: 'c2' };
      }),
    );
    await openFeed({ tur: 'gonderi' });
    expect(query?.getAll('kind')).toEqual(['text', 'image']);
    expect(query?.get('tab')).toBe('following');

    const nav = screen.getByRole('navigation', { name: K.label });
    const current = within(nav).getByRole('link', { name: K.posts });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(current.getAttribute('href')).toBe('/duyurular?tur=gonderi');
    expect(within(nav).getByRole('link', { name: K.all }).getAttribute('href')).toBe('/duyurular');
    const next = new URL(
      screen.getByRole('link', { name: tr.public.nextPage }).getAttribute('href')!,
      'http://x',
    ).searchParams;
    expect(Object.fromEntries(next)).toEqual({ tur: 'gonderi', sonraki: 'c2' });
  });

  it('süzgeçsiz: kind gitmez, "Tümü" seçili; bilinmeyen değer yok sayılır', async () => {
    let kinds: string[] | undefined;
    server.use(
      getGetFeedMockHandler(({ request }) => {
        kinds = new URL(request.url).searchParams.getAll('kind');
        return { items: [publicPost()], next_cursor: '' };
      }),
    );
    await openFeed({ tur: 'opportunity_call' });
    expect(kinds).toEqual([]);
    const nav = screen.getByRole('navigation', { name: K.label });
    expect(within(nav).getByRole('link', { name: K.all }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('takip edilen yoksa boş akış "Kulüpleri keşfet" der', async () => {
    server.use(getGetFeedMockHandler({ items: [], next_cursor: '' }));
    await openFeed({});
    expect(screen.getByText(tr.feed.emptyFollowing)).toBeTruthy();
  });

  it('süzgeçli boş liste kendi metniyle', async () => {
    server.use(getGetFeedMockHandler({ items: [], next_cursor: '' }));
    await openFeed({ tur: 'firsat' });
    expect(screen.getByText(tr.feed.emptyKind)).toBeTruthy();
  });

  it('başka süzgecin imleci (422 page.invalid_cursor) süzgecin ilk sayfasına döner', async () => {
    server.use(problem('get', '/api/v1/feed', { status: 422, code: 'page.invalid_cursor' }));
    await expect(openFeed({ tur: 'firsat', sonraki: 'eski' })).rejects.toThrow('NEXT_REDIRECT');
    expect(redirects).toEqual([{ href: '/duyurular?tur=firsat', locale: 'tr' }]);
  });

  it('imleçsiz okumada aynı hata yönlendirmez, hata sınırına düşer (döngü yok)', async () => {
    server.use(problem('get', '/api/v1/feed', { status: 422, code: 'page.invalid_cursor' }));
    await expect(openFeed({ tur: 'firsat' })).rejects.toThrow();
    expect(redirects).toEqual([]);
  });
});
