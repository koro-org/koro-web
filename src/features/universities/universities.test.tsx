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
import type { ClubCardDTO, DepartmentDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { cacheCalls, resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';
import { http, HttpResponse } from 'msw';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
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
  it('kartlar ayrıntıya bağlanır, arama kutusu GET süzgeci, sonraki sayfa aramayı taşır', async () => {
    server.use(getListUniversitiesMockHandler({ items: [card], next_cursor: 'n' }));
    await render(await ListPage({ params, searchParams: searchParams({ ara: 'odtü' }) }));

    expect(screen.getByRole('heading', { level: 1, name: T.listTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: university.name }).getAttribute('href')).toBe(
      `/universiteler/${UNIVERSITY_ID}`,
    );
    expect(screen.getByText('ODTÜ · Ankara · Devlet üniversitesi')).toBeTruthy();
    const form = screen.getByRole('search', { name: T.searchLabel });
    expect(form.getAttribute('method')).toBe('get');
    expect(within(form).getByRole<HTMLInputElement>('searchbox').value).toBe('odtü');
    expect(screen.getByRole('link', { name: tr.public.nextPage }).getAttribute('href')).toBe(
      '/universiteler?ara=odt%C3%BC&sonraki=n',
    );
  });

  it('boş durum: aramada "eşleşmedi", aramasız genel metin', async () => {
    server.use(getListUniversitiesMockHandler({ items: [] }));
    const searched = await render(
      await ListPage({ params, searchParams: searchParams({ ara: 'yok' }) }),
    );
    expect(screen.getByText(T.noResults)).toBeTruthy();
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
  const stub = ({ next_cursor }: { next_cursor?: string } = {}) =>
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
    );

  it('fakülteler, bölümler, kulüpler; örnek veri kodu görünmez, JSON-LD var', async () => {
    stub();
    const { container } = await render(await DetailPage({ params: detailParams() }));

    expect(screen.getByRole('heading', { level: 1, name: university.name })).toBeTruthy();
    const faculties = screen.getByRole('region', { name: T.facultiesTitle });
    const headings = within(faculties)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(['Mühendislik Fakültesi', 'Mimarlık Fakültesi', T.otherDepartments]);
    const items = within(faculties)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toEqual([
      'Bilgisayar Mühendisliği · Lisans',
      'Makine Mühendisliği · Lisans · 4 yıl',
      'Ortak Program · Yüksek lisans',
    ]);
    expect(within(faculties).getByText(T.noDepartments)).toBeTruthy();

    const clubs = screen.getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(clubs).queryByRole('link', { name: T.allClubs })).toBeNull();

    expect(container.textContent).not.toContain('ORNEK');
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(ld?.textContent).toContain('CollegeOrUniversity');
    expect(ld?.textContent).not.toContain('ORNEK');
  });

  it('kulübün devamı süzgeçli kulüp listesine bağlanır', async () => {
    stub({ next_cursor: 'n' });
    await render(await DetailPage({ params: detailParams() }));
    expect(screen.getByRole('link', { name: T.allClubs }).getAttribute('href')).toBe(
      `/kulupler?university_id=${UNIVERSITY_ID}`,
    );
  });

  it('boş durum: fakülte, bölüm ve kulüp yok', async () => {
    server.use(
      getGetUniversityMockHandler({ ...university, faculties: [] }),
      getListDepartmentsMockHandler({ items: [] }),
      getListClubsMockHandler({ items: [] }),
    );
    await render(await DetailPage({ params: detailParams() }));
    expect(screen.getByText(T.noFaculties)).toBeTruthy();
    expect(screen.getByText(T.noClubs)).toBeTruthy();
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
