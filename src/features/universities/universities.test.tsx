// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetUniversityMockHandler,
  getGetUniversityResponseMock,
  getListClubsMockHandler,
  getListDepartmentsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import type { ClubCardDTO, DepartmentDTO } from '@/lib/api/generated/model';
import { publicEvent } from '@/test/fixtures/public';
import { installWeekStyles } from '@/test/hafta-styles';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';
import { http, HttpResponse } from 'msw';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  unstable_rethrow: () => undefined,
}));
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

const { default: ListPage, generateMetadata: listMetadata } =
  await import('@/app/[locale]/(public)/universiteler/(liste)/page');
const { default: DetailPage, generateMetadata: detailMetadata } =
  await import('@/app/[locale]/(public)/universiteler/[universite]/page');
const { loadUniversityClubs, loadUniversityDepartments, loadUniversityList } =
  await import('./data');
const { universityJsonLd } = await import('./seo');
const { groupByFaculty, readUniversitySearch, toUniversityCardView, toUniversityView } =
  await import('./view');

const T = tr.universities;
const UNIVERSITY_ID = '0192f0a4-3333-7000-8000-000000000003';
const FACULTY_ID = '0192f0a4-3333-7000-8000-000000000004';
const params = Promise.resolve({ locale: 'tr' });
const detailParams = (universite = UNIVERSITY_ID) => Promise.resolve({ locale: 'tr', universite });
const searchParams = (values: Record<string, string> = {}) => Promise.resolve(values);

/** Bugünkü referans verisi: yalnız `yok_code` örnek (`ORNEK-*`), fakültenin kodu yok, bölümü olmayan fakülte var. */
const university = getGetUniversityResponseMock({
  university_id: UNIVERSITY_ID,
  org_id: '0192f0a4-3333-7000-8000-000000000005',
  name: 'Orta Doğu Teknik Üniversitesi',
  short_name: 'ODTÜ',
  city: 'Ankara',
  type: 'state',
  is_active: true,
  yok_code: 'ORNEK-ODTU',
  website_url: 'https://www.metu.edu.tr/',
  faculties: [
    { faculty_id: FACULTY_ID, name: 'Mühendislik Fakültesi' },
    { faculty_id: '0192f0a4-3333-7000-8000-000000000006', name: 'Mimarlık Fakültesi' },
  ],
});
const department = (name: string, over: Partial<DepartmentDTO> = {}): DepartmentDTO => ({
  department_id: name,
  name,
  degree_level: 'bachelor',
  is_active: true,
  university: {
    university_id: UNIVERSITY_ID,
    org_id: university.org_id,
    name: university.name,
    city: university.city,
  },
  ...over,
});
const clubCard = (over: Partial<ClubCardDTO> = {}): ClubCardDTO => ({
  club_id: '0192f0a4-1111-7000-8000-000000000009',
  name: 'Robotik Kulübü',
  slug: 'robotik',
  university_id: UNIVERSITY_ID,
  category: 'technology',
  join_policy: 'open',
  claim_status: 'claimed',
  membership_private: false,
  member_count: null,
  ...over,
});
const card = {
  university_id: UNIVERSITY_ID,
  org_id: university.org_id,
  name: university.name,
  short_name: 'ODTÜ',
  city: 'Ankara',
  type: 'state' as const,
};

beforeEach(resetCacheCalls);

async function render(element: unknown) {
  const tree = await resolveServerTree(element as ReactElement);
  return renderWithProviders(tree as ReactElement);
}

describe('görünüm', () => {
  it('izin listesi: YÖK kodları görünüme girmez, https dışı site alınmaz', () => {
    const view = toUniversityView(university);
    expect(JSON.stringify(view)).not.toContain('ORNEK');
    expect(view).toMatchObject({ shortName: 'ODTÜ', websiteUrl: 'https://www.metu.edu.tr/' });
    expect(toUniversityView({ ...university, website_url: 'http://x.example' }).websiteUrl).toBe(
      undefined,
    );
    expect(toUniversityCardView({ ...card, short_name: undefined })).not.toHaveProperty(
      'shortName',
    );
  });

  it('bölümler fakültelere Türkçe sırayla dağılır; bölümsüz fakülte kalır, fakültesiz bölüm sonda', () => {
    const faculties = [
      { facultyId: 'a', name: 'A' },
      { facultyId: 'b', name: 'B' },
    ];
    const dep = (name: string, facultyId?: string) => ({
      departmentId: name,
      name,
      degreeLevel: 'bachelor' as const,
      ...(facultyId ? { facultyId } : {}),
    });
    const groups = groupByFaculty(faculties, [
      dep('Zooloji', 'a'),
      dep('Çevre', 'a'),
      dep('Biyoloji', 'a'),
      dep('Fakültesiz'),
      dep('Kapanmış fakülte', 'silindi'),
    ]);
    expect(groups.map((g) => [g.name, g.departments.map((d) => d.name)])).toEqual([
      ['A', ['Biyoloji', 'Çevre', 'Zooloji']],
      ['B', []],
      [undefined, ['Fakültesiz', 'Kapanmış fakülte']],
    ]);
    expect(groupByFaculty(faculties, []).length).toBe(2);
    expect(groupByFaculty([], [])).toEqual([]);
  });

  it('arama metni: tek değer, kırpılır, 2 karakterden kısası yok sayılır', () => {
    expect(readUniversitySearch('  odtü ')).toBe('odtü');
    expect(readUniversitySearch(['ankara', 'x'])).toBe('ankara');
    expect(readUniversitySearch('a')).toBeUndefined();
    expect(readUniversitySearch('   ')).toBeUndefined();
    expect(readUniversitySearch(undefined)).toBeUndefined();
    expect(readUniversitySearch('x'.repeat(150))).toHaveLength(100);
  });

  it('JSON-LD: kurum, kısa ad, site, fakülteler; YÖK kodu yok', () => {
    const ld = universityJsonLd(toUniversityView(university), 'https://koro.example/u');
    expect(ld).toMatchObject({
      '@type': 'CollegeOrUniversity',
      alternateName: 'ODTÜ',
      sameAs: ['https://www.metu.edu.tr/'],
    });
    expect(JSON.stringify(ld)).not.toContain('ORNEK');
  });
});

describe('yükleyiciler', () => {
  it('liste: ad sırası + q, saatlik önbellek; geçersiz imleç null', async () => {
    let url = new URL('http://x');
    server.use(
      getListUniversitiesMockHandler(({ request }) => {
        url = new URL(request.url);
        return { items: [card], next_cursor: 'n' };
      }),
    );
    const page = await loadUniversityList('c', 'odtü');
    expect(page?.nextCursor).toBe('n');
    expect(page?.items[0]?.name).toBe(university.name);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: '24',
      cursor: 'c',
      q: 'odtü',
      sort: 'name',
    });
    expect(cacheCalls.life).toEqual(['hours']);

    server.use(problem('get', '/api/v1/universities', { status: 422, code: 'bad_cursor' }));
    expect(await loadUniversityList('bozuk')).toBeNull();
  });

  it('bölümler: bütün sayfalar en büyük sayfa boyutuyla dolaşılır', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get('*/api/v1/universities/:id/departments', ({ request }) => {
        const query = new URL(request.url).searchParams;
        expect(query.get('limit')).toBe('100');
        const cursor = query.get('cursor');
        seen.push(cursor);
        return HttpResponse.json(
          cursor
            ? { items: [department('İkinci')] }
            : { items: [department('Birinci')], next_cursor: 'n' },
        );
      }),
    );
    const items = await loadUniversityDepartments(UNIVERSITY_ID);
    expect(items.map((d) => d.name)).toEqual(['Birinci', 'İkinci']);
    expect(seen).toEqual([null, 'n']);
  });

  it('kulüpler: university_id süzgeci, sitemap etiketi; devamı hasMore', async () => {
    let url = new URL('http://x');
    server.use(
      getListClubsMockHandler(({ request }) => {
        url = new URL(request.url);
        return {
          items: [clubCard({ membership_private: true, member_count: 50 })],
          next_cursor: 'n',
        };
      }),
    );
    const clubs = await loadUniversityClubs(UNIVERSITY_ID);
    expect(clubs.hasMore).toBe(true);
    expect(clubs.items[0]?.memberCount).toBeNull();
    expect(url.searchParams.get('university_id')).toBe(UNIVERSITY_ID);
    expect(url.searchParams.get('sort')).toBe('name');
    expect(cacheCalls.tags).toEqual(['sitemap']);
    expect(cacheCalls.life).toEqual(['minutes']);
  });
});

describe('/universiteler', () => {
  const second = {
    ...card,
    university_id: 'ikinci',
    name: 'İkinci Üniversite',
    short_name: 'İÜ',
    city: 'İstanbul',
  };
  /** Liste istekleri (`q`/`city`/`type`/`cursor`'lı); süzgeçsiz tam okuma (şehir çipleri) ayrı sayılır. */
  function listHandler(pages: Record<string, { items: (typeof card)[]; next_cursor?: string }>) {
    const queries: URLSearchParams[] = [];
    server.use(
      getListUniversitiesMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        if (query.get('limit') === '100') return { items: [card, second] };
        queries.push(query);
        return pages[query.get('cursor') ?? ''] ?? { items: [] };
      }),
    );
    return queries;
  }

  it('kartlar ayrıntıya bağlanır; arama + şehir ve tür seçicileri GET süzgeci, Go süzgeci alır', async () => {
    const queries = listHandler({ '': { items: [card], next_cursor: 'n' } });
    await render(
      await ListPage({
        params,
        searchParams: searchParams({ ara: 'odtü', sehir: 'Ankara', tur: 'devlet' }),
      }),
    );

    expect(screen.getByRole('heading', { level: 1, name: T.listTitle })).toBeTruthy();
    // Kartta kısa ad başlık, tam ad ve şehir altında; açıklama paragrafı yok.
    expect(screen.getByRole('link', { name: 'ODTÜ' }).getAttribute('href')).toBe(
      `/universiteler/${UNIVERSITY_ID}`,
    );
    expect(screen.getByText(`${university.name} · Ankara`)).toBeTruthy();
    expect(screen.queryByText(T.listDescription)).toBeNull();
    const form = screen.getByRole('search', { name: T.search });
    expect(form.getAttribute('method')).toBe('get');
    expect(within(form).getByRole<HTMLInputElement>('searchbox', { name: T.search }).value).toBe(
      'odtü',
    );
    // v1.2 F1 (WEB-172): tek satır, şehir ve tür yerel seçici; tür seçeneklerinde "Diğer".
    const city = within(form).getByRole<HTMLSelectElement>('combobox', {
      name: tr.public.filters.city,
    });
    expect(city.name).toBe('sehir');
    expect(city.value).toBe('Ankara');
    expect(city.options[0]?.textContent).toBe(tr.public.filters.allCities);
    const type = within(form).getByRole<HTMLSelectElement>('combobox', { name: T.type });
    expect(type.name).toBe('tur');
    expect(type.value).toBe('devlet');
    expect(Array.from(type.options).map((o) => o.textContent)).toEqual([
      T.types.all,
      T.types.devlet,
      T.types.vakif,
      T.types.diger,
    ]);
    expect(within(form).queryByRole('group')).toBeNull();
    // Sonraki sayfa var: toplam bilinmiyor, sayı yazılmaz (canlı bölge boş).
    expect(form.querySelector('[aria-live="polite"]')?.textContent).toBe('');
    expect(queries[0]?.get('city')).toBe('Ankara');
    expect(queries[0]?.get('type')).toBe('state');
    expect(queries[0]?.get('q')).toBe('odtü');
    expect(screen.getByRole('link', { name: tr.public.showMore }).getAttribute('href')).toBe(
      '/universiteler?ara=odt%C3%BC&sehir=Ankara&tur=devlet&sayfa=2',
    );
  });

  it('"Daha fazla göster" sonraki sayfayı listeye ekler; liste bitince düğme yok', async () => {
    listHandler({ '': { items: [card], next_cursor: 'n' }, n: { items: [second] } });
    await render(await ListPage({ params, searchParams: searchParams({ sayfa: '2' }) }));
    expect(screen.getByRole('link', { name: 'ODTÜ' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'İÜ' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: tr.public.showMore })).toBeNull();
    // Liste baştan sona okundu: sonuç sayısı kesin (F1, aria-live).
    expect(
      screen.getByRole('search', { name: T.search }).querySelector('[aria-live="polite"]')
        ?.textContent,
    ).toBe('2 üniversite');
  });

  it('"Diğer" türü Go’ya `other` olarak gider; imleçli adreste sayı yazılmaz', async () => {
    const queries = listHandler({ '': { items: [card] }, c: { items: [second] } });
    const first = await render(
      await ListPage({ params, searchParams: searchParams({ tur: 'diger' }) }),
    );
    expect(queries[0]?.get('type')).toBe('other');
    expect(screen.getByRole('search').querySelector('[aria-live="polite"]')?.textContent).toBe(
      '1 üniversite',
    );
    first.unmount();
    await render(await ListPage({ params, searchParams: searchParams({ sonraki: 'c' }) }));
    expect(screen.getByRole('link', { name: 'İÜ' })).toBeTruthy();
    expect(screen.getByRole('search').querySelector('[aria-live="polite"]')?.textContent).toBe('');
  });

  it('boş durum: süzgeçte "uyan üniversite yok" + temizle, süzgeçsiz "henüz yok" + etkinlikler', async () => {
    listHandler({});
    const searched = await render(
      await ListPage({ params, searchParams: searchParams({ ara: 'yok' }) }),
    );
    expect(screen.getByText(T.noResults)).toBeTruthy();
    expect(screen.getByRole('link', { name: tr.public.filters.clear }).getAttribute('href')).toBe(
      '/universiteler',
    );
    searched.unmount();

    await render(await ListPage({ params, searchParams: searchParams() }));
    expect(screen.getByText(T.empty)).toBeTruthy();
    expect(screen.getByRole('link', { name: tr.public.exploreEvents }).getAttribute('href')).toBe(
      '/etkinlikler',
    );
  });

  it('geçersiz imleç 404; Go hatası yerinde "Yüklenemedi." + Tekrar dene', async () => {
    server.use(problem('get', '/api/v1/universities', { status: 400, code: 'bad_cursor' }));
    await expect(
      ListPage({ params, searchParams: searchParams({ sonraki: 'bozuk' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    server.use(problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }));
    await render(await ListPage({ params, searchParams: searchParams({ tur: 'vakif' }) }));
    expect(screen.getByRole('alert').textContent).toContain(tr.errorPages.section.title);
    expect(screen.getByRole('link', { name: tr.errorPages.retry }).getAttribute('href')).toBe(
      '/universiteler?tur=vakif',
    );
  });

  it('metadata: ilk sayfa dizinde; imleçli, aramalı, süzgeçli ve uzatılmış sayfa dizin dışı, kanonik aynı', async () => {
    const first = await listMetadata({ params, searchParams: searchParams() });
    expect(first.title).toBe(T.listTitle);
    expect(first.robots).toEqual({ index: true, follow: true });
    for (const query of [
      { sonraki: 'n' },
      { ara: 'odtü' },
      { sehir: 'Ankara' },
      { tur: 'devlet' },
      { sayfa: '2' },
    ] as Record<string, string>[]) {
      const meta = await listMetadata({ params, searchParams: searchParams(query) });
      expect(meta.robots).toEqual({ index: false, follow: true });
      expect(meta.alternates?.canonical).toBe(first.alternates?.canonical);
    }
  });
});

describe('/universiteler/[universite]', () => {
  installWeekStyles();
  const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  const event = (id: string, title: string, startsAt: string, category = 'workshop') =>
    publicEvent({
      event_id: `0192f0a4-7b1c-7d2e-8f3a-${id.padStart(12, '0')}`,
      slug: id,
      title,
      category,
      starts_at: startsAt,
      ends_at: startsAt,
      cover_public_url: undefined,
    });
  const stub = ({
    next_cursor,
    events = [
      event('1', 'Bugünkü atölye', new Date(Date.now() + 60_000).toISOString()),
      event('2', 'Uzak söyleşi', future(40), 'talk'),
    ],
  }: { next_cursor?: string; events?: unknown[] } = {}) => {
    let eventsUrl = new URL('http://x');
    server.use(
      getGetUniversityMockHandler(university),
      getListDepartmentsMockHandler({
        items: [
          department('Makine Mühendisliği', { faculty_id: FACULTY_ID, duration_years: 4 }),
          department('Bilgisayar Mühendisliği', { faculty_id: FACULTY_ID }),
          department('Ortak Program', { degree_level: 'master' }),
        ],
      }),
      getListClubsMockHandler({ items: [clubCard()], next_cursor }),
      getListImportedEventsMockHandler({ items: [] }),
      getListEventsMockHandler(({ request }) => {
        eventsUrl = new URL(request.url);
        return { items: events } as never;
      }),
    );
    return () => eventsUrl;
  };

  it('çipler eşleşmeyen tüm günleri gizler ve aynı tarih ile kampüsü Tümünü gör bağlantısına taşır', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-19T19:50:00Z'));
    try {
      stub({
        events: [
          event('1', 'Geçmiş atölye', '2026-11-28T15:00:00Z'),
          event('2', 'Salı sunumu', '2026-12-22T15:00:00Z'),
          event('3', 'Cuma sergisi', '2027-01-01T15:00:00Z'),
        ],
      });
      await render(await DetailPage({ params: detailParams() }));
      const region = screen.getByRole('region', { name: T.upcoming });
      const upcoming = within(region);
      const more = () =>
        upcoming.getByRole('link', { name: tr.home.week.all }).getAttribute('href');
      const radios = upcoming.getAllByRole('radio');
      const base = `/etkinlikler?universite=${UNIVERSITY_ID}`;
      expect(more()).toBe(base);
      expect(upcoming.queryByRole('link', { name: 'Geçmiş atölye' })).toBeNull();
      expect(upcoming.getAllByRole('link')).toHaveLength(3);
      for (const radio of radios.slice(1)) {
        radio.click();
        expect(upcoming.getAllByRole('link')).toHaveLength(1);
        expect(more()).toBe(`${base}&tarih=${radio.getAttribute('value')}`);
        expect(getComputedStyle(region.querySelector('[data-bos]')!).display).toBe('block');
      }
      radios[0]!.click();
      expect(upcoming.getByRole('link', { name: 'Salı sunumu' })).toBeTruthy();
      expect(upcoming.getByRole('link', { name: 'Cuma sergisi' })).toBeTruthy();
      expect(getComputedStyle(region.querySelector('[data-bos]')!).display).toBe('none');
    } finally {
      clock.mockRestore();
    }
  });

  it('kampüs sayfası (S1): başlık + takip, yaklaşan etkinlikler yerinde süzen çiplerle, kategoriler, kulüpler, fakülteler daraltılmış', async () => {
    const eventsUrl = stub();
    const { container } = await render(await DetailPage({ params: detailParams() }));

    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      university.name,
    ]);
    // Bilgi satırı yalnız şehir (S1: sayı satırı çizilmez).
    expect(screen.getByText('Ankara')).toBeTruthy();
    expect(screen.getByRole('link', { name: T.backHome }).getAttribute('href')).toBe('/');
    // Oturumsuz okur: "Takip et" giriş bağlantısı, dönüşte bu sayfa.
    const follow = screen.getAllByRole('link', { name: tr.follows.actions.follow })[0];
    expect(follow?.getAttribute('href')).toContain('/giris');

    // Yaklaşan etkinlikler: gün gün, tarih çipleri radyo (yerinde süzer), "Tümünü gör" kampüse süzülmüş listeye.
    const upcoming = screen.getByRole('region', { name: T.upcoming });
    expect(upcoming.classList.contains('koro-hafta-suzgec')).toBe(true);
    const dates = within(upcoming).getByRole('group', { name: tr.public.filters.dates.label });
    expect(within(dates).getAllByRole('radio')).toHaveLength(4);
    expect(within(upcoming).getByRole('link', { name: 'Bugünkü atölye' })).toBeTruthy();
    expect(within(upcoming).getByRole('link', { name: 'Uzak söyleşi' })).toBeTruthy();
    expect(
      within(upcoming).getByRole('link', { name: tr.home.week.all }).getAttribute('href'),
    ).toBe(`/etkinlikler?universite=${UNIVERSITY_ID}`);
    expect(eventsUrl().searchParams.getAll('university_id')).toEqual([UNIVERSITY_ID]);

    const categories = screen.getByRole('region', { name: T.categoriesTitle });
    expect(
      within(categories)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [tr.events.categories.talk, `/etkinlikler?universite=${UNIVERSITY_ID}&kategori=talk`],
      [tr.events.categories.workshop, `/etkinlikler?universite=${UNIVERSITY_ID}&kategori=workshop`],
    ]);

    const clubs = screen.getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(clubs).getByRole('img', { name: tr.koro.club.verified })).toBeTruthy();
    // Prototip kartı (`koro-kulup--liste`): h3 ad, kategori çipi + kısa ad; kartta "Takip et" yok (WEB-119).
    expect(within(clubs).getByRole('heading', { level: 3, name: 'Robotik Kulübü' })).toBeTruthy();
    expect(within(clubs).queryByRole('link', { name: tr.follows.actions.follow })).toBeNull();
    // "Tümünü gör" her zaman (prototip): kulüp listesine bu üniversitenin süzgeciyle.
    expect(within(clubs).getByRole('link', { name: T.allClubs }).getAttribute('href')).toBe(
      `/kulupler?universite=${UNIVERSITY_ID}`,
    );

    const details = container.querySelector('details');
    expect(details?.hasAttribute('open')).toBe(false);
    const faculties = within(details as HTMLElement);
    expect(faculties.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Mühendislik Fakültesi',
      'Mimarlık Fakültesi',
      T.otherDepartments,
    ]);
    expect(faculties.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bilgisayar Mühendisliği · Lisans',
      'Makine Mühendisliği · Lisans · 4 yıl',
      'Ortak Program · Yüksek lisans',
    ]);

    expect(container.textContent).not.toContain('ORNEK');
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(ld?.textContent).toContain('CollegeOrUniversity');
    expect(ld?.textContent).not.toContain('ORNEK');
  });
  it('bu hafta etkinlik yoksa yaklaşanlar gün gün; kulübün devamı süzgeçli kulüp listesine bağlanır', async () => {
    stub({ next_cursor: 'n', events: [event('3', 'Uzak söyleşi', future(40), 'talk')] });
    await render(await DetailPage({ params: detailParams() }));
    const upcoming = screen.getByRole('region', { name: T.upcoming });
    expect(within(upcoming).getByRole('link', { name: 'Uzak söyleşi' })).toBeTruthy();
    const clubs = screen.getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByRole('link', { name: T.allClubs }).getAttribute('href')).toBe(
      `/kulupler?universite=${UNIVERSITY_ID}`,
    );
  });

  it('boş durum: etkinlik tek cümle; kulüp ve fakülte yoksa bölüm yok', async () => {
    server.use(
      getGetUniversityMockHandler({ ...university, faculties: [] }),
      getListDepartmentsMockHandler({ items: [] }),
      getListClubsMockHandler({ items: [] }),
      getListEventsMockHandler({ items: [] }),
    );
    const { container } = await render(await DetailPage({ params: detailParams() }));
    expect(screen.getByText(T.noEvents)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: tr.follows.actions.follow })).toHaveLength(1);
    expect(screen.queryByRole('region', { name: T.clubsTitle })).toBeNull();
    expect(screen.queryByRole('group', { name: T.categoriesTitle })).toBeNull();
    expect(container.querySelector('details')).toBeNull();
  });

  it('etkinlik okunamazsa sayfa açılır, bölüm boş', async () => {
    stub();
    server.use(problem('get', '/api/v1/events', { status: 503, code: 'unavailable' }));
    await render(await DetailPage({ params: detailParams() }));
    expect(screen.getByText(T.noEvents)).toBeTruthy();
  });

  it("biçim dışı kimlik API'ye gitmeden, bulunmayan üniversite Go'dan 404", async () => {
    let calls = 0;
    server.use(
      http.get('*/api/v1/universities/:id', () => {
        calls++;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await expect(DetailPage({ params: detailParams('../admin') })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(calls).toBe(0);

    server.use(
      problem('get', `/api/v1/universities/${UNIVERSITY_ID}`, { status: 404, code: 'not_found' }),
    );
    await expect(DetailPage({ params: detailParams() })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('metadata: başlık, açıklama, kanonik ayrıntı yolu', async () => {
    server.use(getGetUniversityMockHandler(university));
    const meta = await detailMetadata({ params: detailParams() });
    expect(meta.title).toBe(university.name);
    expect(meta.description).toBe(
      `${university.name} (Ankara): fakülteler, bölümler ve öğrenci kulüpleri.`,
    );
    expect(String(meta.alternates?.canonical)).toContain(`/universiteler/${UNIVERSITY_ID}`);
    expect(meta.robots).toEqual({ index: true, follow: true });
  });
});
