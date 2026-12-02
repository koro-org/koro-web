// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetUniversityMockHandler,
  getGetUniversityResponseMock,
  getListClubsMockHandler,
  getListDepartmentsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import type { ClubCardDTO, DepartmentDTO } from '@/lib/api/generated/model';
import { publicEvent } from '@/test/fixtures/public';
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
}));
vi.mock('@/i18n/navigation', async () => {
  const { navigationMock } = await import('@/test/navigation-mock');
  return {
    ...navigationMock,
    // `Pager` nesne biçiminde adres verir: gerçek `Link` gibi metne çevrilir.
    Link({
      href,
      children,
    }: {
      href: string | { pathname: string; query: Record<string, string> };
      children: ReactNode;
    }) {
      const url =
        typeof href === 'string'
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query).toString()}`;
      return <a href={url}>{children}</a>;
    },
  };
});
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { default: ListPage, generateMetadata: listMetadata } =
  await import('@/app/[locale]/(public)/universiteler/page');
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
  it('kutular ayrıntıya bağlanır, arama kutusu GET filtresi, sonraki sayfa aramayı taşır', async () => {
    server.use(getListUniversitiesMockHandler({ items: [card], next_cursor: 'n' }));
    await render(await ListPage({ params, searchParams: searchParams({ ara: 'odtü' }) }));

    expect(screen.getByRole('heading', { level: 1, name: T.listTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: university.name }).getAttribute('href')).toBe(
      `/universiteler/${UNIVERSITY_ID}`,
    );
    // Logo yoksa kısa ad amblemde (süs); açıklama paragrafı yok (07 ilke 2).
    expect(screen.queryByText(T.listDescription)).toBeNull();
    const form = screen.getByRole('search', { name: tr.public.filters.label });
    expect(form.getAttribute('method')).toBe('get');
    expect(
      within(form).getByRole<HTMLInputElement>('searchbox', { name: T.searchQuery }).value,
    ).toBe('odtü');
    expect(screen.getByRole('link', { name: tr.public.nextPage }).getAttribute('href')).toBe(
      '/universiteler?ara=odt%C3%BC&sonraki=n',
    );
  });

  it('boş durum: aramada "filtreye uyan yok" + temizle, aramasız genel metin', async () => {
    server.use(getListUniversitiesMockHandler({ items: [] }));
    const searched = await render(
      await ListPage({ params, searchParams: searchParams({ ara: 'yok' }) }),
    );
    expect(screen.getByText(tr.public.filters.noResults)).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: tr.public.filters.clear })[0]?.getAttribute('href'),
    ).toBe('/universiteler');
    searched.unmount();

    await render(await ListPage({ params, searchParams: searchParams() }));
    expect(screen.getByText(tr.public.empty)).toBeTruthy();
  });

  it('geçersiz imleç 404; Go hatası fırlar (hata sınırı)', async () => {
    server.use(problem('get', '/api/v1/universities', { status: 400, code: 'bad_cursor' }));
    await expect(
      ListPage({ params, searchParams: searchParams({ sonraki: 'bozuk' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    server.use(problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }));
    await expect(ListPage({ params, searchParams: searchParams() })).rejects.toMatchObject({
      status: 503,
    });
  });

  it('metadata: ilk sayfa dizinde; imleçli ve aramalı sayfa dizin dışı, kanonik aynı', async () => {
    const first = await listMetadata({ params, searchParams: searchParams() });
    expect(first.title).toBe(T.listTitle);
    expect(first.robots).toEqual({ index: true, follow: true });
    for (const query of [{ sonraki: 'n' }, { ara: 'odtü' }] as Record<string, string>[]) {
      const meta = await listMetadata({ params, searchParams: searchParams(query) });
      expect(meta.robots).toEqual({ index: false, follow: true });
      expect(meta.alternates?.canonical).toBe(first.alternates?.canonical);
    }
  });
});

describe('/universiteler/[universite]', () => {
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
      getListEventsMockHandler(({ request }) => {
        eventsUrl = new URL(request.url);
        return { items: events } as never;
      }),
    );
    return () => eventsUrl;
  };

  it('kampüs sayfası: başlık + takip, tarih çipleri, şerit, kategoriler, kulüpler, fakülteler daraltılmış', async () => {
    const eventsUrl = stub();
    const { container } = await render(await DetailPage({ params: detailParams() }));

    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      university.name,
    ]);
    // Bilgi satırı: şehir · yaklaşan etkinlik · kulüp (Go listesi tamken sayı).
    expect(screen.getByText('Ankara · 2 yaklaşan etkinlik · 1 kulüp')).toBeTruthy();
    // Oturumsuz okur: "Takip et" giriş bağlantısı, dönüşte bu sayfa.
    const follow = screen.getAllByRole('link', { name: tr.follows.actions.follow })[0];
    expect(follow?.getAttribute('href')).toContain('/giris');

    // Tarih çipleri kampüse süzülmüş etkinlik listesine götürür.
    const dates = screen.getByRole('group', { name: tr.public.filters.dates.label });
    expect(
      within(dates).getByRole('link', { name: tr.public.filters.dates.today }).getAttribute('href'),
    ).toBe(`/etkinlikler?universite=${UNIVERSITY_ID}&tarih=bugun`);

    // Bu hafta yalnız bu haftanın etkinliği; uzak etkinlik şeritte yok.
    const strip = screen.getByRole('region', { name: T.thisWeek });
    expect(within(strip).getByRole('link', { name: 'Bugünkü atölye' })).toBeTruthy();
    expect(within(strip).queryByRole('link', { name: 'Uzak söyleşi' })).toBeNull();
    expect(eventsUrl().searchParams.getAll('university_id')).toEqual([UNIVERSITY_ID]);

    const categories = screen.getByRole('group', { name: T.categoriesTitle });
    expect(
      within(categories)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [`${tr.events.categories.talk}1`, `/etkinlikler?universite=${UNIVERSITY_ID}&kategori=talk`],
      [
        `${tr.events.categories.workshop}1`,
        `/etkinlikler?universite=${UNIVERSITY_ID}&kategori=workshop`,
      ],
    ]);

    const clubs = screen.getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(clubs).getByRole('img', { name: tr.koro.club.verified })).toBeTruthy();
    expect(within(clubs).queryByRole('link', { name: T.allClubs })).toBeNull();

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

  it('bu hafta etkinlik yoksa yaklaşanlar; kulübün devamı süzgeçli kulüp listesine bağlanır', async () => {
    stub({ next_cursor: 'n', events: [event('3', 'Uzak söyleşi', future(40), 'talk')] });
    await render(await DetailPage({ params: detailParams() }));
    const strip = screen.getByRole('region', { name: T.upcoming });
    expect(within(strip).getByRole('link', { name: 'Uzak söyleşi' })).toBeTruthy();
    expect(screen.getByRole('link', { name: T.allClubs }).getAttribute('href')).toBe(
      `/kulupler?universite=${UNIVERSITY_ID}`,
    );
    // Kulüp listesi tam değil: bilgi satırında kulüp sayısı yok.
    expect(screen.getByText('Ankara · 1 yaklaşan etkinlik')).toBeTruthy();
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
