// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListClubsResponseMock,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import tr from '@/messages/tr.json';
import { EVENT_ID, publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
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
const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
const IMPORTED_ID = '0192f0a4-3333-7000-8000-000000000003';
// Çarşamba 2 Aralık 2026, 13:00 (Türkiye): "Bu hafta" = 2–6 Aralık.
const NOW = Date.parse('2026-12-02T10:00:00Z');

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

function mockLists() {
  const queries: { events?: URLSearchParams; imported?: URLSearchParams } = {};
  server.use(
    getListEventsMockHandler(({ request }) => {
      queries.events = new URL(request.url).searchParams;
      return {
        items: [publicEvent({ starts_at: '2026-12-04T15:00:00Z' }) as never],
        next_cursor: undefined,
      };
    }),
    getListImportedEventsMockHandler(({ request }) => {
      queries.imported = new URL(request.url).searchParams;
      return {
        items: [
          {
            id: IMPORTED_ID,
            kind: 'imported',
            label: 'Otomatik toplandı',
            title: 'Kariyer söyleşisi',
            starts_at: '2026-12-03T12:00:00Z',
            all_day: false,
            category: 'talk',
            source_url: 'https://ytu.edu.tr/e',
            source_host: 'ytu.edu.tr',
            source_kind: 'web',
            source_handle: 'ytu.edu.tr',
            first_seen_at: '2026-11-20T09:00:00Z',
            university_id: UNIVERSITY_ID,
          },
        ],
      };
    }),
    getListUniversitiesMockHandler({
      items: [
        { university_id: UNIVERSITY_ID, name: 'Yıldız Teknik Üniversitesi', short_name: 'YTÜ' },
      ],
    } as never),
    getListClubsMockHandler(club),
  );
  return queries;
}

beforeEach(() => {
  resetCacheCalls();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => vi.restoreAllMocks());

async function openPage() {
  const tree = await resolveServerTree((await Page({ params })) as ReactElement);
  return renderWithProviders(tree as ReactElement);
}

const section = (name: string) => screen.getByRole('region', { name });

describe('/ (ana sayfa, WEB-098)', () => {
  it('ilk ekran: tek satır başlık, arama + üniversite seçici, tarih çipleri; görünür düğme yok', async () => {
    mockLists();
    await openPage();

    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    const form = screen.getByRole('search', { name: tr.public.filters.searchEvents });
    expect(form.getAttribute('method')).toBe('get');
    expect(form.getAttribute('action')).toBe('/etkinlikler');
    const field = within(form);
    expect(field.getByLabelText(tr.public.filters.searchEvents).getAttribute('name')).toBe('ara');
    const university = field.getByLabelText(tr.public.filters.university) as HTMLSelectElement;
    expect(university.getAttribute('name')).toBe('universite');
    expect([...university.options].map((o) => o.textContent)).toEqual([
      tr.public.filters.allUniversities,
      'Yıldız Teknik Üniversitesi',
    ]);
    // Tek düğme JS'siz gönderim içindir ve görünmez (odakta görünür).
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.className).toContain('sr-only');

    const dates = screen.getByRole('group', { name: tr.public.filters.dates.label });
    expect(
      within(dates).getByRole('link', { name: tr.public.filters.dates.today }).getAttribute('href'),
    ).toBe('/etkinlikler?tarih=bugun');

    // Tanıtım altbilgiye indi (07 ilke 1).
    expect(screen.queryByText('Kimler için?')).toBeNull();
    expect(screen.queryByText('Ürünlerimiz')).toBeNull();
  });

  it('"Bu hafta": Koro ve toplanan etkinlik aynı kartla, bu haftanın aralığında', async () => {
    const queries = mockLists();
    await openPage();

    const week = section(T.week.title);
    const links = within(week)
      .getAllByRole('link')
      .map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([
      [T.week.all, '/etkinlikler?tarih=bu-hafta'],
      ['Kariyer söyleşisi', `/etkinlikler/toplanan/${IMPORTED_ID}`],
      ['Go atölyesi', `/etkinlikler/${EVENT_ID}-go-atolyesi`],
    ]);
    expect(within(week).getByText('ytu.edu.tr')).toBeTruthy();
    expect(within(week).queryByText('Otomatik toplandı')).toBeNull();
    expect(queries.events?.get('starts_from')).toBe('2026-12-02');
    expect(queries.events?.get('starts_to')).toBe('2026-12-06');
    expect(queries.imported?.get('to')).toBe('2026-12-07T00:00:00+03:00');
  });

  it('kategoriler, üniversiteler, kulüpler ve iki bağlantılı bant; JSON-LD korunur', async () => {
    mockLists();
    const { container } = await openPage();

    const categories = section(T.categories.title);
    expect(
      within(categories)
        .getByRole('link', { name: tr.events.categories.career })
        .getAttribute('href'),
    ).toBe('/etkinlikler?kategori=career');
    expect(within(categories).getAllByRole('link')).toHaveLength(8);

    const universities = section(T.universities.title);
    expect(
      within(universities)
        .getByRole('link', { name: 'Yıldız Teknik Üniversitesi' })
        .getAttribute('href'),
    ).toBe(`/universiteler/${UNIVERSITY_ID}`);

    const clubs = section(T.clubs.title);
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(clubs).getByText(tr.clubs.categories.technology)).toBeTruthy();

    const band = screen.getByRole('navigation', { name: T.band.label });
    expect(
      within(band)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/kulupler', '/sirket/yeni']);

    const ld = container.querySelector('script[type="application/ld+json"]');
    const graph = JSON.parse(ld?.textContent ?? '{}')['@graph'];
    expect(graph.map((n: { '@type': string }) => n['@type'])).toEqual(['Organization', 'WebSite']);
  });

  it('Go hatasında ya da boş veride bölüm düşer, sayfa açık kalır; sayı satırı uydurulmaz', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
      problem('get', '/api/v1/clubs', { status: 503, code: 'unavailable' }),
      problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }),
    );
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(screen.queryByRole('region', { name: T.week.title })).toBeNull();
    expect(screen.queryByRole('region', { name: T.clubs.title })).toBeNull();
    expect(screen.queryByRole('region', { name: T.universities.title })).toBeNull();
    // Üniversite kataloğu okunamazsa seçici düşer, arama kalır.
    expect(screen.queryByLabelText(tr.public.filters.university)).toBeNull();
    expect(screen.getByRole('searchbox', { name: tr.public.filters.searchEvents })).toBeTruthy();
    expect(screen.queryByText(/\d+ etkinlik ·/)).toBeNull();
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
