// @vitest-environment jsdom
import { isValidElement, type ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PostArticle } from '@/features/feed/components/post-list';
import { ApiError } from '@/lib/api/http';
import { EVENT_ID } from '@/test/fixtures/public';

const loadEvent = vi.hoisted(() => vi.fn());
vi.mock('@/features/events/data', () => ({ loadEvent }));
vi.mock('@/features/feed/resolve', () => ({
  requirePublicPost: async () => ({
    post_id: 'p1',
    author: { kind: 'club', slug: 'robotik', name: 'Robotik', org_id: 'o1' },
    event: { event_id: EVENT_ID },
    like_count: 0,
  }),
}));
vi.mock('@/features/feed/seo', () => ({
  postExcerpt: () => undefined,
  postJsonLd: () => ({}),
  postTitle: () => 'Duyuru',
}));
vi.mock('@/features/public/event-cards', () => ({ koroEventKart: (event: unknown) => event }));
vi.mock('@/features/public/seo', () => ({
  absoluteUrl: (path: string) => path,
  publicPageMetadata: () => ({}),
  siteUrl: () => new URL('https://koro.example'),
}));
vi.mock('@/i18n/server', () => ({ initLocale: async () => 'tr' }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const { default: Page } = await import('@/app/[locale]/(public)/gonderiler/[gonderi]/page');

const article = async () => {
  const main = (await Page({
    params: Promise.resolve({ locale: 'tr', gonderi: 'p1' }),
  })) as ReactElement<{ children: ReactElement[] }>;
  const found = main.props.children.find((el) => isValidElement(el) && el.type === PostArticle);
  return found!.props as { eventCard?: unknown };
};

// Süslü ayraç gerekli: dönen sahte işlevi Vitest temizlik işlevi sanıp test sonunda çağırır.
beforeEach(() => {
  loadEvent.mockReset();
});

describe('public gönderi sayfasında etkinlik kartı', () => {
  it('etkinlik okunursa tam kart', async () => {
    loadEvent.mockResolvedValue({ eventId: EVENT_ID });
    expect((await article()).eventCard).toBeTruthy();
  });

  it.each([
    ['yok (404)', () => Promise.resolve(null)],
    ['429', () => Promise.reject(new ApiError(429, null))],
    ['5xx', () => Promise.reject(new ApiError(503, null))],
    ['ağ', () => Promise.reject(new TypeError('fetch failed'))],
  ])('%s: sayfa açılır, küçük bağlantı kalır (WEB-136)', async (_, read) => {
    loadEvent.mockImplementation(read);
    expect((await article()).eventCard).toBeUndefined();
  });
});
