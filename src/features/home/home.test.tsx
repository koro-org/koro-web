// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListClubsResponseMock,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import tr from '@/messages/tr.json';
import { EVENT_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { default: Page, generateMetadata } = await import('@/app/[locale]/(public)/page');
const { homeJsonLd } = await import('./seo');

const T = tr.home;
const params = Promise.resolve({ locale: 'tr' });

const club = getListClubsResponseMock({
  items: [
    {
      club_id: '0192f0a4-1111-7000-8000-000000000009',
      name: 'Robotik Kulübü',
      slug: 'robotik',
      university_id: 'u',
      category: 'technology',
      join_policy: 'open',
      claim_status: 'claimed',
      membership_private: false,
      member_count: 42,
      logo_public_url: undefined,
    },
  ],
  next_cursor: undefined,
});

beforeEach(resetCacheCalls);

async function openPage() {
  const tree = await resolveServerTree((await Page({ params })) as ReactElement);
  return renderWithProviders(tree as ReactElement);
}

function section(name: string) {
  return screen.getByRole('region', { name });
}

describe('/ (ana sayfa)', () => {
  it('tanım, kimler için kartları, etkinlikler, kulüpler, Ürünlerimiz ve JSON-LD', async () => {
    server.use(
      getListEventsMockHandler({ items: [{ ...publicEvent(), visibility: 'public' }] }),
      getListClubsMockHandler(club),
    );
    const { container } = await openPage();

    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(screen.queryByText('Bu sayfa tasarım tamamlanınca burada olacak.')).toBeNull();

    const audiences = section(T.audiences.title);
    const cta = (name: string) =>
      within(audiences).getByRole('link', { name }).getAttribute('href');
    expect(cta(T.audiences.student.cta)).toBe('/kayit');
    expect(cta(T.audiences.club.cta)).toBe('/kulupler');
    expect(cta(T.audiences.company.cta)).toBe('/sirket/yeni');
    expect(cta(T.audiences.university.cta)).toBe('/giris');

    const events = section(T.events.title);
    expect(within(events).getByRole('link', { name: 'Go atölyesi' }).getAttribute('href')).toBe(
      `/etkinlikler/${EVENT_ID}-go-atolyesi`,
    );
    expect(within(events).getByRole('link', { name: T.events.all }).getAttribute('href')).toBe(
      '/etkinlikler',
    );

    const clubs = section(T.clubs.title);
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );

    expect(
      within(section(T.products.title))
        .getByRole('link', { name: T.products.link })
        .getAttribute('href'),
    ).toBe('/urunlerimiz');

    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(ld?.textContent ?? '{}')['@graph'][0]['@type']).toBe('Organization');

    // WEB-040 kalıbı: liste yükleyicileri `sitemap` etiketi + kısa ömür.
    expect(cacheCalls.tags).toEqual(['sitemap', 'sitemap']);
  });

  it('Go hatasında bölüm düşer, sayfa açık kalır; etkinlik yoksa boş durum', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      problem('get', '/api/v1/clubs', { status: 503, code: 'unavailable' }),
    );
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(within(section(T.events.title)).getByText(T.events.empty)).toBeTruthy();
    expect(screen.queryByRole('region', { name: T.clubs.title })).toBeNull();
  });

  it('dizine açık, kanonik kök adres', async () => {
    const meta = await generateMetadata({ params });
    expect(meta.title).toBe(T.metaTitle);
    expect(meta.description).toBe(T.metaDescription);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(String(meta.alternates?.canonical)).toBe('http://localhost:3000/');
  });
});

describe('homeJsonLd', () => {
  it('Organization + WebSite, site yayıncısı platform', () => {
    const data = homeJsonLd({
      siteUrl: 'https://koro.example',
      pageUrl: 'https://koro.example/en',
      name: 'Koro',
      description: 'd',
      locale: 'en',
    });
    expect(data).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': 'https://koro.example/#organization',
          name: 'Koro',
          url: 'https://koro.example/',
        },
        {
          '@type': 'WebSite',
          '@id': 'https://koro.example/#website',
          name: 'Koro',
          url: 'https://koro.example/en',
          description: 'd',
          inLanguage: 'en',
          publisher: { '@id': 'https://koro.example/#organization' },
        },
      ],
    });
  });
});
