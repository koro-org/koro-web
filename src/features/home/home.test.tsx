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
import { installWeekStyles } from '@/test/hafta-styles';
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
      university_id: UNIVERSITY_ID,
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
  const queries: { events: URLSearchParams[]; imported: URLSearchParams[] } = {
    events: [],
    imported: [],
  };
  server.use(
    getListEventsMockHandler(({ request }) => {
      queries.events.push(new URL(request.url).searchParams);
      return {
        items: [publicEvent({ starts_at: '2026-12-04T15:00:00Z' }) as never],
        next_cursor: undefined,
      };
    }),
    getListImportedEventsMockHandler(({ request }) => {
      queries.imported.push(new URL(request.url).searchParams);
      return {
        items: [
          {
            id: IMPORTED_ID,
            kind: 'imported',
            label: 'Otomatik toplandı',
            ended: false,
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

describe('/ (ana sayfa, WEB-098 → WEB-109 S1)', () => {
  installWeekStyles();
  it('vitrin: tek başlık, alt cümle, arama hapı (arama + üniversite + Ara); `data-koro-vitrin`', async () => {
    mockLists();
    const { container } = await openPage();

    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(screen.getByText(T.lead)).toBeTruthy();
    expect(container.querySelector('[data-koro-vitrin]')).toBeTruthy();
    const form = screen.getByRole('search', { name: tr.public.filters.searchEvents });
    expect(form.getAttribute('method')).toBe('get');
    expect(form.getAttribute('action')).toBe('/etkinlikler');
    const field = within(form);
    expect(field.getByLabelText(tr.events.searchLabel).getAttribute('name')).toBe('ara');
    const university = field.getByLabelText(tr.public.filters.university) as HTMLSelectElement;
    expect(university.getAttribute('name')).toBe('universite');
    expect([...university.options].map((o) => o.textContent)).toEqual([
      tr.public.filters.allUniversities,
      'Yıldız Teknik Üniversitesi',
    ]);
    expect(field.getByRole('button', { name: tr.public.filters.submit })).toBeTruthy();

    // Tanıtım altbilgiye indi (07 ilke 1); kategori kutuları S1'de yok.
    expect(screen.queryByText('Kimler için?')).toBeNull();
    expect(screen.queryByText('Kategoriler')).toBeNull();
  });

  it('"Bu hafta": yerinde süzen tarih çipleri, gün gün Koro ve toplanan etkinlik aynı kartla', async () => {
    const queries = mockLists();
    const { container } = await openPage();

    const week = section(T.week.title);
    expect(week.classList.contains('koro-hafta-suzgec')).toBe(true);
    const dates = within(week).getByRole('group', { name: tr.public.filters.dates.label });
    const radios = within(dates).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((r) => r.id)).toEqual([
      'tarih-bu-hafta',
      'tarih-bugun',
      'tarih-yarin',
      'tarih-hafta-sonu',
    ]);
    expect(radios[0]!.checked).toBe(true);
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
    // Gün öğeleri çip etiketlerini taşır; günü olmayan çipin boş durumu `data-bos`.
    expect(container.querySelectorAll('#bu-hafta [data-gun]').length).toBeGreaterThan(0);
    // Bu hafta (bugün → Pazar) ve önümüzdeki hafta (Pazartesi → Pazar) ayrı okunur.
    const ranges = queries.events.map((q) => [q.get('starts_from'), q.get('starts_to')]);
    expect(ranges).toContainEqual([null, null]);
    expect(ranges).toContainEqual(['2026-12-07', '2026-12-13']);
    expect(queries.imported.map((q) => q.get('to'))).toContain('2026-12-07T00:00:00+03:00');
    radios[2]!.click();
    expect(within(week).getByRole('link', { name: T.week.all }).getAttribute('href')).toBe(
      '/etkinlikler?tarih=yarin',
    );
    expect(within(week).queryByRole('link', { name: 'Go atölyesi' })).toBeNull();
    expect(within(week).getByRole('link', { name: 'Kariyer söyleşisi' })).toBeTruthy();
  });

  it('bu hafta bitenler düşer ve sürenler kalır, haftaya bağlantısı yalnız sonraki günleri açar', async () => {
    mockLists();
    server.use(
      getListEventsMockHandler({
        items: [
          publicEvent({
            event_id: '1',
            title: 'Geçmiş',
            starts_at: '2026-11-28T16:00:00Z',
            ends_at: '2026-11-28T17:00:00Z',
          }),
          publicEvent({
            event_id: '2',
            title: 'Dünkü gece',
            starts_at: '2026-12-01T20:30:00Z',
            ends_at: '2026-12-02T11:00:00Z',
          }),
          publicEvent({
            event_id: '3',
            title: 'Haftaya',
            starts_at: '2026-12-06T21:00:00Z',
            ends_at: '2026-12-06T23:00:00Z',
          }),
        ],
      } as never),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await openPage();
    const week = within(section(T.week.title));
    expect(week.getByRole('link', { name: 'Dünkü gece' })).toBeTruthy();
    expect(week.getByText(tr.koro.event.ongoing)).toBeTruthy();
    expect(week.queryByRole('link', { name: 'Haftaya' })).toBeNull();
    expect(screen.queryByText('Geçmiş')).toBeNull();
    const next = within(section(T.nextWeek.title));
    expect(next.getByRole('link', { name: T.nextWeek.all }).getAttribute('href')).toBe(
      '/etkinlikler?baslangic=2026-12-07&bitis=2026-12-13',
    );
  });

  it('Sıradaki okulun ilk geçerli etkinliğidir, iki hafta ile sınırlanmaz', async () => {
    mockLists();
    const limits: string[] = [];
    server.use(
      getListEventsMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        if (query.get('university_id') !== UNIVERSITY_ID) return { items: [] };
        limits.push(query.get('limit')!);
        const ended = publicEvent({
          title: 'Kapanan',
          starts_at: '2026-12-02T06:00:00Z',
          ends_at: '2026-12-02T10:00:00Z',
        });
        const next = publicEvent({
          title: 'Ocak buluşması',
          starts_at: '2027-01-05T06:00:00Z',
          ends_at: '2027-01-05T08:00:00Z',
        });
        return { items: query.get('limit') === '1' ? [ended] : [ended, next] } as never;
      }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await openPage();
    const schools = within(section(T.universities.title));
    expect(schools.getByText('Ocak buluşması')).toBeTruthy();
    expect(schools.getByText('5 Ocak')).toBeTruthy();
    expect(schools.queryByText('Kapanan')).toBeNull();
    expect(limits).toEqual(['1', '100']);
  });

  it('kulüpler, üniversiteler ("Sıradaki") ve iki yönlendirme; JSON-LD korunur', async () => {
    const queries = mockLists();
    const { container } = await openPage();

    const universities = section(T.universities.title);
    expect(within(universities).getByText('Kariyer söyleşisi')).toBeTruthy();
    for (const requests of [queries.events, queries.imported]) {
      expect(
        requests.filter((q) => q.has('university_id')).map((q) => Object.fromEntries(q)),
      ).toEqual([{ university_id: UNIVERSITY_ID, limit: '1' }]);
    }
    expect(within(universities).getByRole('link', { name: 'YTÜ' }).getAttribute('href')).toBe(
      `/universiteler/${UNIVERSITY_ID}`,
    );

    const clubs = section(T.clubs.title);
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(clubs).getByText(tr.clubs.categories.technology, { exact: false })).toBeTruthy();
    // Prototip kartı (`koro-kulup--liste`, WEB-119): h3 ad + kategori çipi + üniversitenin kısa adı; kapak yok.
    expect(within(clubs).getByRole('heading', { level: 3, name: 'Robotik Kulübü' })).toBeTruthy();
    expect(within(clubs).getByText('YTÜ')).toBeTruthy();
    expect(clubs.querySelector('[data-slot="kirpma-kapak"]')).toBeNull();

    const band = screen.getByRole('region', { name: T.band.label });
    expect(
      within(band)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/kulupler', '/sirket/yeni']);

    const ld = container.querySelector('script[type="application/ld+json"]');
    const graph = JSON.parse(ld?.textContent ?? '{}')['@graph'];
    expect(graph.map((n: { '@type': string }) => n['@type'])).toEqual(['Organization', 'WebSite']);
  });

  it('boş hafta: tek cümle ve "Etkinlikleri keşfet"; Go hatasında öteki bölümler düşer', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
      problem('get', '/api/v1/clubs', { status: 503, code: 'unavailable' }),
      problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }),
    );
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    const week = section(T.week.title);
    expect(within(week).getByText(T.week.empty)).toBeTruthy();
    expect(within(week).getByRole('link', { name: tr.events.explore })).toBeTruthy();
    expect(screen.queryByRole('region', { name: T.clubs.title })).toBeNull();
    expect(screen.queryByRole('region', { name: T.universities.title })).toBeNull();
    // Üniversite kataloğu okunamazsa seçici düşer, arama kalır.
    expect(screen.queryByLabelText(tr.public.filters.university)).toBeNull();
    expect(screen.getByRole('searchbox', { name: tr.events.searchLabel })).toBeTruthy();
  });

  it('"Bu hafta" okunamazsa bölüm hata kutusu ("Yüklenemedi." + Tekrar dene)', async () => {
    mockLists();
    server.use(problem('get', '/api/v1/events', { status: 503, code: 'unavailable' }));
    await openPage();
    const week = section(T.week.title);
    expect(within(week).getByRole('alert').textContent).toContain(tr.errorPages.section.title);
    expect(within(week).getByRole('button', { name: tr.errorPages.retry })).toBeTruthy();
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
