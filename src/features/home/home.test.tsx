// @vitest-environment jsdom
import { isInaccessible, screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListClubsResponseMock,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getGetFeedMockHandler } from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import { getGetPublicSummaryMockHandler } from '@/lib/api/generated/endpoints/stats/stats.msw';
import tr from '@/messages/tr.json';
import { EVENT_ID, POST_ID, publicEvent, publicPost } from '@/test/fixtures/public';
import { installWeekStyles } from '@/test/hafta-styles';
import { problem, server } from '@/test/msw';
import { resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTimeZone: async () => 'Europe/Istanbul',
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
    getGetPublicSummaryMockHandler({
      upcoming_events: 1234,
      koro_events: 34,
      imported_events: 1200,
      clubs: 69,
      universities: 5,
    }),
  );
  return queries;
}

beforeEach(() => {
  incoming.headers = new Headers();
  resetCacheCalls();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => vi.restoreAllMocks());

async function openPage() {
  const tree = await resolveServerTree((await Page({ params })) as ReactElement);
  return renderWithProviders(tree as ReactElement);
}

const section = (name: string) => screen.getByRole('region', { name });

describe('/ (ana sayfa, WEB-098 → WEB-109 S1 → WEB-171 v1.2)', () => {
  installWeekStyles();
  it('vitrin: tek başlık, alt cümle, arama hapı (arama + üniversite + Ara), public sayaç; `data-koro-vitrin`', async () => {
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

    // Sayaç (v1.2, `getPublicSummary`): yaklaşan etkinlik (Koro + toplanan), kulüp, üniversite; sayılar kalın.
    const counter = container.querySelector('[data-slot="vitrin-sayac"]');
    expect(counter?.textContent).toBe('1.234 etkinlik·69 kulüp·5 üniversite');
    expect([...counter!.querySelectorAll('strong')].map((b) => b.textContent)).toEqual([
      '1.234',
      '69',
      '5',
    ]);
    // Süs kırpma (v1.2'de kalktı) yok.
    expect(
      container.querySelector('[data-koro-vitrin] svg[viewBox="20 51 160 123.24"]'),
    ).toBeNull();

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
    // Yalnız bu hafta (bugün → Pazar) okunur; "Önümüzdeki hafta" bloğu v1.2'de kalktı.
    const ranges = queries.events.map((q) => [q.get('starts_from'), q.get('starts_to')]);
    expect(ranges).toContainEqual([null, null]);
    expect(ranges).not.toContainEqual(['2026-12-07', '2026-12-13']);
    expect(screen.queryByRole('heading', { name: 'Önümüzdeki hafta' })).toBeNull();
    expect(queries.imported.map((q) => q.get('to'))).toContain('2026-12-07T00:00:00+03:00');
    radios[2]!.click();
    expect(within(week).getByRole('link', { name: T.week.all }).getAttribute('href')).toBe(
      '/etkinlikler?tarih=yarin',
    );
    expect(within(week).queryByRole('link', { name: 'Go atölyesi' })).toBeNull();
    expect(within(week).getByRole('link', { name: 'Kariyer söyleşisi' })).toBeTruthy();
  });

  it('günü olmayan çip kendi aralığının boş durumunu gösterir (Bugün, Yarın, Hafta sonu)', async () => {
    mockLists();
    server.use(
      getListEventsMockHandler({
        items: [
          publicEvent({
            event_id: '1',
            title: 'Yarınki atölye',
            starts_at: '2026-12-03T15:00:00Z',
            ends_at: '2026-12-03T17:00:00Z',
          }),
        ],
      } as never),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await openPage();
    const week = within(section(T.week.title));
    const radios = week.getAllByRole('radio') as HTMLInputElement[];
    const texts = [T.week.empty, T.week.emptyToday, T.week.emptyTomorrow, T.week.emptyWeekend];
    const visible = () =>
      texts.filter((text) => {
        const node = week.queryByText(text);
        return node !== null && !isInaccessible(node);
      });
    // Tümü: hafta boş değil, boş durum yok.
    expect(week.getByRole('link', { name: 'Yarınki atölye' })).toBeTruthy();
    expect(visible()).toEqual([]);
    radios[1]!.click();
    expect(visible()).toEqual([T.week.emptyToday]);
    radios[2]!.click();
    expect(visible()).toEqual([]);
    expect(week.getByRole('link', { name: 'Yarınki atölye' })).toBeTruthy();
    radios[3]!.click();
    expect(visible()).toEqual([T.week.emptyWeekend]);
    radios[0]!.click();
  });

  it('bu hafta bitenler düşer ve sürenler kalır, haftaya düşen etkinlik ana sayfada yok', async () => {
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
    expect(screen.queryByRole('link', { name: 'Haftaya' })).toBeNull();
  });

  it('kulüpler, üniversite şeridi ve iki yönlendirme; başlıklar listeye bağlanır; JSON-LD korunur', async () => {
    const queries = mockLists();
    const { container } = await openPage();

    // Üniversiteler (v1.2): tek satır "kısa ad + şehir" şeridi; kart ve "Sıradaki" yok, okul başına okuma yok.
    const universities = section(T.universities.title);
    expect(
      within(universities)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [T.universities.title, '/universiteler'],
      ['YTÜ', `/universiteler/${UNIVERSITY_ID}`],
    ]);
    expect(within(universities).queryByText('Kariyer söyleşisi')).toBeNull();
    for (const requests of [queries.events, queries.imported]) {
      expect(requests.filter((q) => q.has('university_id'))).toEqual([]);
    }

    const clubs = section(T.clubs.title);
    // Başlık listeye bağlanır; "Tümünü gör" yalnız "Bu hafta"da.
    expect(within(clubs).getByRole('link', { name: T.clubs.title }).getAttribute('href')).toBe(
      '/kulupler',
    );
    expect(screen.getAllByRole('link', { name: T.week.all })).toHaveLength(1);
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
    ).toEqual(['/kulupler-icin', '/sirketler-icin']);
    expect(within(band).getByText(T.band.clubs)).toBeTruthy();
    expect(within(band).getByText(T.band.companies)).toBeTruthy();
    // Kartlarda işaret konturu (süs): mor kartta sol, gece kartta sağ figür.
    expect(
      [...band.querySelectorAll('svg[aria-hidden="true"][viewBox$=" 46 87 133"]')].map((svg) =>
        svg.getAttribute('viewBox'),
      ),
    ).toEqual(['15 46 87 133', '98 46 87 133']);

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
      problem('get', '/api/v1/public/summary', { status: 503, code: 'unavailable' }),
    );
    const { container } = await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    const week = section(T.week.title);
    expect(within(week).getByText(T.week.empty)).toBeTruthy();
    expect(within(week).getByRole('link', { name: tr.events.explore })).toBeTruthy();
    // Seçili çip aralığını söyler: "Bugün" seçiliyken "Bu hafta etkinlik yok." değil.
    const radios = within(week).getAllByRole('radio') as HTMLInputElement[];
    const shown = (text: string) => !isInaccessible(within(week).getByText(text));
    radios[1]!.click();
    expect(shown(T.week.emptyToday)).toBe(true);
    expect(shown(T.week.empty)).toBe(false);
    expect(within(week).queryByRole('link', { name: tr.events.explore })).toBeNull();
    radios[3]!.click();
    expect(shown(T.week.emptyWeekend)).toBe(true);
    expect(shown(T.week.emptyToday)).toBe(false);
    radios[0]!.click();
    expect(screen.queryByRole('region', { name: T.clubs.title })).toBeNull();
    expect(screen.queryByRole('region', { name: T.universities.title })).toBeNull();
    // Üniversite kataloğu okunamazsa seçici düşer, arama kalır.
    expect(screen.queryByLabelText(tr.public.filters.university)).toBeNull();
    expect(screen.getByRole('searchbox', { name: tr.events.searchLabel })).toBeTruthy();
    // Sayaç okunamazsa çizilmez.
    expect(container.querySelector('[data-slot="vitrin-sayac"]')).toBeNull();
  });

  it('"Kampüsten duyurular" anonimde yok, akış hiç istenmez', async () => {
    mockLists();
    let feedCalls = 0;
    server.use(
      getGetFeedMockHandler(() => {
        feedCalls += 1;
        return { items: [publicPost()] };
      }),
    );
    await openPage();
    expect(screen.queryByRole('region', { name: T.posts.title })).toBeNull();
    expect(feedCalls).toBe(0);
  });

  it('oturumluda "Kampüsten duyurular": `getFeed` keşfet, dört kompakt kart, başlık Duyurular’a', async () => {
    mockLists();
    incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
    let seen: URLSearchParams | undefined;
    const posts = [
      publicPost({ published_at: '2026-12-02T07:00:00Z' }),
      publicPost({
        post_id: '0192f0a4-2222-7000-8000-000000000003',
        title: 'Yaz stajı',
        commercial_label: true,
        author: {
          org_id: '0192f0a4-5555-7000-8000-000000000005',
          kind: 'company',
          name: 'Örnek Şirket',
          slug: 'ornek-sirket',
          verified: false,
          logo_url: undefined,
        },
      }),
      ...['4', '5', '6'].map((n) =>
        publicPost({ post_id: `0192f0a4-2222-7000-8000-00000000000${n}`, title: `Duyuru ${n}` }),
      ),
    ];
    server.use(
      problem('get', '/api/v1/me/recommendations', { status: 503, code: 'unavailable' }),
      getGetFeedMockHandler(({ request }) => {
        seen = new URL(request.url).searchParams;
        return { items: posts };
      }),
    );
    await openPage();

    expect(Object.fromEntries(seen!)).toEqual({ tab: 'discover', limit: '4' });
    const region = section(T.posts.title);
    expect(region.classList.contains('bg-secondary')).toBe(true);
    expect(within(region).getByRole('link', { name: T.posts.title }).getAttribute('href')).toBe(
      '/duyurular',
    );
    const cards = within(region).getAllByRole('article');
    expect(cards).toHaveLength(4);
    const first = within(cards[0]!);
    expect(
      first.getByRole('heading', { level: 3, name: 'Bahar şenliği başvuruları açıldı' }),
    ).toBeTruthy();
    expect(first.getByRole('link').getAttribute('href')).toBe(`/gonderiler/${POST_ID}`);
    expect(first.getByText('ODTÜ Robotik')).toBeTruthy();
    expect(first.getByRole('img', { name: tr.feed.verified })).toBeTruthy();
    expect(cards[0]!.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-02T07:00:00Z');
    expect(first.getByText('Stant için son gün cuma.')).toBeTruthy();
    expect(first.queryByText(tr.feed.commercial)).toBeNull();
    const second = within(cards[1]!);
    expect(second.getByText(tr.feed.commercial)).toBeTruthy();
    expect(second.queryByRole('img', { name: tr.feed.verified })).toBeNull();
    expect(within(region).queryByText('Duyuru 6')).toBeNull();
  });

  it('oturumluda akış boş ya da okunamazsa bölüm yok', async () => {
    mockLists();
    incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
    server.use(
      problem('get', '/api/v1/me/recommendations', { status: 503, code: 'unavailable' }),
      getGetFeedMockHandler({ items: [] }),
    );
    await openPage();
    expect(screen.queryByRole('region', { name: T.posts.title })).toBeNull();
    server.use(problem('get', '/api/v1/feed', { status: 401, code: 'auth.unauthenticated' }));
    await openPage();
    expect(screen.queryByRole('region', { name: T.posts.title })).toBeNull();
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
