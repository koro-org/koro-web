// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import {
  getListCompaniesMockHandler,
  getListCompanySectorsMockHandler,
  getSearchOrgsMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { CLUBS_PATH, universityClubsPath } from '@/features/public/paths';
import tr from '@/messages/tr.json';
import { publicEvent } from '@/test/fixtures/public';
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

const events = await import('@/app/[locale]/(public)/etkinlikler/page');
const clubs = await import('@/app/[locale]/(public)/kulupler/(liste)/page');
const companies = await import('@/app/[locale]/(public)/sirketler/(liste)/page');

const T = tr.public.filters;
const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
const props = (search: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'tr' }),
  searchParams: Promise.resolve(search),
});

async function renderPage(
  Page: (p: ReturnType<typeof props>) => Promise<ReactElement>,
  search = {},
) {
  return renderWithProviders((await resolveServerTree(await Page(props(search)))) as ReactElement);
}

beforeEach(() => {
  resetCacheCalls();
  server.use(
    getListUniversitiesMockHandler({
      items: [{ university_id: UNIVERSITY_ID, name: 'ODTÜ' }],
    } as never),
    getListEventsMockHandler({ items: [] }),
    getListImportedEventsMockHandler({ items: [] }),
    getListClubsMockHandler({ items: [] }),
    getListCompaniesMockHandler({ items: [] }),
    getSearchOrgsMockHandler({ items: [] }),
  );
});

describe('süzgeç formu', () => {
  it('etkinlik: GET formu, etiketli alanlar, adresteki değerler; JS gerektirmez', async () => {
    await renderPage(events.default, {
      ara: 'robotik',
      kategori: 'workshop',
      bicim: 'online',
      sehir: 'Ankara',
      universite: UNIVERSITY_ID,
      kulup: 'robotik',
      baslangic: '2026-11-01',
      bitis: '2026-12-01',
    });
    const form = screen.getByRole('search', { name: T.label });
    expect(form.getAttribute('method')).toBe('get');
    expect(form.getAttribute('action')).toBeNull();
    const field = within(form);
    expect(field.getByLabelText(tr.events.searchLabel)).toHaveProperty('value', 'robotik');
    expect(field.getByLabelText(tr.events.searchLabel).getAttribute('name')).toBe('ara');
    // Satır içi seçiciler; öteki alanlar "Filtre" penceresinde ve ana formun JS'siz "Filtreler" bölmesinde (WEB-109);
    // kulüp adı düzenlenmez, gizli alanla taşınır. Her ad gönderimde bir kez gider.
    expect(field.getByLabelText(tr.events.category)).toHaveProperty('value', 'workshop');
    expect(field.getByLabelText(T.university)).toHaveProperty('value', UNIVERSITY_ID);
    const submitted = new FormData(form as HTMLFormElement);
    const sent = (name: string) => submitted.getAll(name);
    expect(sent('bicim')).toEqual(['online']);
    expect(sent('sehir')).toEqual(['Ankara']);
    expect(sent('kulup')).toEqual(['robotik']);
    expect(sent('baslangic')).toEqual(['2026-11-01']);
    expect(sent('bitis')).toEqual(['2026-12-01']);
    expect(sent('kategori')).toEqual(['workshop']);
    expect(form.querySelector('input[type="hidden"][name="kulup"]')).toHaveProperty(
      'value',
      'robotik',
    );
    expect(field.getByRole('button', { name: 'Filtre (6)' })).toBeTruthy();
    expect(form.querySelector('[name="sonraki"]')).toBeNull();
  });

  it('süzgeç yokken alanlar kapalı, temizleme bağlantısı yok', async () => {
    await renderPage(events.default);
    const form = screen.getByRole('search', { name: T.label });
    expect(within(form).getByRole('button', { name: T.sheet })).toBeTruthy();
    expect(screen.queryByRole('link', { name: T.clear })).toBeNull();
    // Hiç etkinlik yok: tek cümle + "Kulüpleri keşfet" (07 §4.10).
    expect(screen.getByText(tr.events.agenda.empty)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: tr.events.agenda.exploreClubs }).getAttribute('href'),
    ).toBe('/kulupler');
  });

  it('kulüp (WEB-172, v1.2 F1): tek satır arama + üniversite ve kategori seçicileri; "Diğer" var, hassas kategori ve sahiplenme yok', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListClubsMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return { items: [] };
      }),
    );
    await renderPage(clubs.default, { ara: 'satranç', kategori: 'technology', sahiplenme: 'true' });
    const form = screen.getByRole('search', { name: T.searchClubs });
    expect(form.getAttribute('method')).toBe('get');
    expect(within(form).getByRole('searchbox', { name: T.searchClubs })).toHaveProperty(
      'value',
      'satranç',
    );
    expect(within(form).queryByRole('group')).toBeNull();
    const category = within(form).getByRole<HTMLSelectElement>('combobox', {
      name: tr.clubs.category,
    });
    expect(category.name).toBe('kategori');
    expect(category.value).toBe('technology');
    const labels = Array.from(category.options).map((o) => o.textContent);
    expect(labels[0]).toBe(tr.clubs.allCategories);
    expect(labels.at(-1)).toBe(tr.clubs.categories.other);
    expect(labels).toHaveLength(11);
    for (const sensitive of ['religious', 'political', 'identity'] as const) {
      expect(labels).not.toContain(tr.clubs.categories[sensitive]);
    }
    const university = within(form).getByRole<HTMLSelectElement>('combobox', {
      name: T.university,
    });
    expect(university.name).toBe('universite');
    expect(Array.from(university.options).map((o) => [o.value, o.textContent])).toEqual([
      ['', T.allUniversities],
      [UNIVERSITY_ID, 'ODTÜ'],
    ]);
    expect(within(form).queryByLabelText(T.claimed)).toBeNull();
    expect(query?.has('claimed')).toBe(false);
    // Liste boş ve tamamı okundu: sayı kesin ("0 kulüp"), canlı bölgede.
    expect(form.querySelector('[aria-live="polite"]')?.textContent).toBe('0 kulüp');
    const submitted = new FormData(form as HTMLFormElement);
    expect(Object.fromEntries(submitted)).toEqual({
      ara: 'satranç',
      universite: '',
      kategori: 'technology',
    });
  });

  it("kulüp kartı (B6): ad bağlantısı, kategori çipi + üniversite kısa adı; kartta eylem yok, 24'lük sayfa", async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListClubsMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return {
          items: [
            {
              club_id: 'k1',
              name: 'Robotik Kulübü',
              slug: 'robotik',
              university_id: UNIVERSITY_ID,
              category: 'technology',
              join_policy: 'open',
              claim_status: 'claimed',
              membership_private: false,
            },
          ],
          next_cursor: 'n',
        } as never;
      }),
    );
    await renderPage(clubs.default);
    const card = screen.getByRole('link', { name: 'Robotik Kulübü' }).closest('article')!;
    expect(screen.getByRole('link', { name: 'Robotik Kulübü' }).getAttribute('href')).toBe(
      '/kulupler/robotik',
    );
    expect(within(card).getByText(tr.clubs.categories.technology)).toBeTruthy();
    expect(within(card).getByText('ODTÜ')).toBeTruthy();
    expect(within(card).getByRole('img', { name: tr.koro.club.verified })).toBeTruthy();
    expect(within(card).queryByRole('button')).toBeNull();
    expect(query?.get('limit')).toBe('24');
    expect(screen.getByRole('link', { name: tr.public.showMore }).getAttribute('href')).toBe(
      '/kulupler?sayfa=2',
    );
    // Sonraki sayfa var: toplam bilinmiyor, "24 kulüp" gibi uydurma sayı yazılmaz.
    expect(
      screen.getByRole('search', { name: T.searchClubs }).querySelector('[aria-live="polite"]')
        ?.textContent,
    ).toBe('');
  });

  it('şirket: arama ve şehir çipleri (şehirler etkin şirketlerden, en çok olan önce)', async () => {
    const card = (slug: string, city: string) => ({
      org_id: slug,
      kind: 'company' as const,
      name: slug,
      slug,
      city,
      verified: false,
    });
    server.use(
      getListCompaniesMockHandler({
        items: [card('a', 'Ankara'), card('b', 'İzmir'), card('c', 'İzmir')],
      }),
    );
    await renderPage(companies.default, { ara: 'acme', sehir: 'İzmir' });
    const form = screen.getByRole('search', { name: T.searchCompanies });
    expect(within(form).getByRole('searchbox', { name: T.searchCompanies })).toHaveProperty(
      'value',
      'acme',
    );
    const cities = within(form).getByRole('group', { name: T.city });
    expect(
      within(cities)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([T.allCities, 'İzmir', 'Ankara']);
    expect(within(cities).getByRole('link', { name: 'İzmir' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('üniversite kataloğu okunamazsa alan düşer, liste açılır', async () => {
    server.use(problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }));
    await renderPage(events.default);
    expect(screen.queryByLabelText(T.university)).toBeNull();
    expect(screen.getByLabelText(tr.events.searchLabel)).toBeTruthy();
  });
});

describe('aramanın bölümü (WEB-181, mobil-kulup-arama)', () => {
  const K = tr.public.searchScope;

  it('kulüp aramasından etkinliklere geçiş metni ve üniversiteyi taşır, kategoriyi taşımaz', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListClubsMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return {
          items: [{ club_id: UNIVERSITY_ID, name: 'ODTÜ Müzik Kulübü', slug: 'odtu-muzik' }],
        } as never;
      }),
    );
    await renderPage(clubs.default, { ara: 'Müzik', universite: UNIVERSITY_ID, kategori: 'arts' });
    expect(query?.get('q')).toBe('Müzik');
    expect(query?.get('university_id')).toBe(UNIVERSITY_ID);
    const nav = screen.getByRole('navigation', { name: K.label });
    expect(within(nav).getByRole('link', { name: K.events }).getAttribute('href')).toBe(
      `/etkinlikler?ara=M%C3%BCzik&universite=${UNIVERSITY_ID}`,
    );
    expect(within(nav).getByText(K.clubs).closest('[aria-current="page"]')).toBeTruthy();
  });

  it('arama yoksa bölüm seçimi yok', async () => {
    await renderPage(clubs.default, { universite: UNIVERSITY_ID });
    expect(screen.queryByRole('navigation', { name: K.label })).toBeNull();
  });
});

describe('boş sonuç ve sayfalama', () => {
  it.each([{ ara: 'olmayan' }, { tarih: 'bugun' }])(
    'boş sonuçta filtreye özel metin ve tek temizleme bağlantısı (%o)',
    async (search) => {
      await renderPage(events.default, search);
      expect(screen.getByText(tr.events.agenda.noResults)).toBeTruthy();
      expect(screen.queryByText(tr.events.agenda.empty)).toBeNull();
      expect(screen.getByRole('link', { name: T.clear }).getAttribute('href')).toBe('/etkinlikler');
    },
  );

  it.each(['2026-11-28', '2026-12-01'])(
    '28 Kasım–%s tarih aralığı tek seçim sayılır ve iki uç birlikte kalkar',
    async (bitis) => {
      await renderPage(events.default, { baslangic: '2026-11-28', bitis });
      expect(screen.getByRole('button', { name: 'Filtre (1)' })).toBeTruthy();
      const selected = within(screen.getByRole('list', { name: T.selected }));
      expect(selected.getByRole('link').getAttribute('href')).toBe('/etkinlikler');
      expect(screen.getByRole('link', { name: T.clear }).getAttribute('href')).toBe('/etkinlikler');
    },
  );

  it('okul kataloğu yüklenemediğinde de boş sonuç temizlenebilir', async () => {
    server.use(problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }));
    await renderPage(events.default, { universite: UNIVERSITY_ID });
    expect(screen.getByText(tr.events.agenda.noResults)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.clear }).getAttribute('href')).toBe('/etkinlikler');
    expect(screen.getByRole('link', { name: T.dates.today }).getAttribute('href')).toBe(
      `/etkinlikler?universite=${UNIVERSITY_ID}&tarih=bugun`,
    );
  });

  it('"Daha fazla göster" pencereyi uzatır, filtreleri taşır, geçersiz değeri taşımaz', async () => {
    server.use(getListEventsMockHandler({ items: [publicEvent() as never] }));
    await renderPage(events.default, { ara: 'robotik', kategori: 'gecersiz', sehir: 'Van' });
    const href = screen.getByRole('link', { name: tr.events.agenda.more }).getAttribute('href')!;
    const query = new URL(href, 'http://x').searchParams;
    expect(Object.fromEntries(query)).toEqual({ ara: 'robotik', sehir: 'Van', pencere: '2' });
    expect(screen.queryByRole('link', { name: tr.public.nextPage })).toBeNull();
  });

  it('şirket: süzgeçli liste de listCompanies; askıdaki şirket (searchOrgs) görünmez', async () => {
    const card = (name: string, slug: string) => ({
      org_id: slug,
      kind: 'company' as const,
      name,
      slug,
      verified: false,
    });
    const queries: URLSearchParams[] = [];
    let searched = false;
    server.use(
      getListCompaniesMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return { items: [{ ...card('Etkin Şirket', 'etkin'), sector_code: 'energy' }] };
      }),
      getSearchOrgsMockHandler(() => {
        searched = true;
        return { items: [card('Etkin Şirket', 'etkin'), card('Askıdaki Şirket', 'askida')] };
      }),
    );
    server.use(
      getListCompanySectorsMockHandler({
        items: [{ code: 'energy', name_tr: 'Enerji', name_en: 'Energy' }],
      }),
    );
    await renderPage(companies.default, { ara: 'sirket', sehir: 'Van', sektor: 'energy' });
    expect(screen.getByRole('link', { name: 'Etkin Şirket' })).toBeTruthy();
    expect(screen.queryByText('Askıdaki Şirket')).toBeNull();
    expect(searched).toBe(false);
    const list = queries.find((query) => query.has('q'));
    expect(list?.get('q')).toBe('sirket');
    expect(list?.get('city')).toBe('Van');
    expect(list?.get('sector_code')).toBe('energy');
    // Satırda katalogdaki adıyla (BE-243).
    expect(screen.getAllByText('Enerji').length).toBeGreaterThan(1);
    expect(list?.get('sort')).toBe('name');
    expect(list?.has('kind')).toBe(false);
  });
});

describe('şirket sektörü (BE-243)', () => {
  it('katalog dışı sektör Go’ya gitmez; katalog okunamazsa süzgeç düşer, liste açılır', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      getListCompaniesMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return { items: [] };
      }),
      getListCompanySectorsMockHandler({
        items: [{ code: 'energy', name_tr: 'Enerji', name_en: 'Energy' }],
      }),
    );
    const view = await renderPage(companies.default, { sektor: 'yazilim' });
    expect(screen.getByRole('combobox', { name: T.sector }).textContent).toBe(T.allSectors);
    view.unmount();
    server.use(problem('get', '/api/v1/company-sectors', { status: 503, code: 'unavailable' }));
    await renderPage(companies.default, { sektor: 'energy' });
    expect(screen.queryByRole('combobox', { name: T.sector })).toBeNull();
    expect(screen.getByRole('search', { name: T.searchCompanies })).toBeTruthy();
    expect(queries.some((query) => query.has('sector_code'))).toBe(false);
  });
});

describe('üniversite sayfasından gelen bağlantı (WEB-070)', () => {
  it('universityClubsPath süzgeçli liste açar: Go süzgeci alır, üniversite seçili, dizine girmez', async () => {
    let query: URLSearchParams | undefined;
    server.use(
      getListClubsMockHandler(({ request }) => {
        query = new URL(request.url).searchParams;
        return { items: [] };
      }),
    );
    const link = new URL(universityClubsPath(UNIVERSITY_ID), 'http://x');
    expect(link.pathname).toBe(CLUBS_PATH);
    const search = Object.fromEntries(link.searchParams);
    await renderPage(clubs.default, search);
    expect(query?.get('university_id')).toBe(UNIVERSITY_ID);
    const form = screen.getByRole('search', { name: T.searchClubs });
    expect(
      within(form).getByRole<HTMLSelectElement>('combobox', { name: T.university }).value,
    ).toBe(UNIVERSITY_ID);
    const meta = await clubs.generateMetadata(props(search));
    expect((meta.robots as { index: boolean }).index).toBe(false);
  });
});

describe('metadata', () => {
  const robots = async (
    generate: (p: ReturnType<typeof props>) => Promise<{ robots?: unknown; alternates?: unknown }>,
    search?: Record<string, string>,
  ) => {
    const meta = await generate(props(search));
    return {
      index: (meta.robots as { index: boolean }).index,
      canonical: (meta.alternates as { canonical: string }).canonical,
    };
  };

  it.each([
    ['etkinlikler', events.generateMetadata, { kategori: 'workshop' }],
    ['kulupler', clubs.generateMetadata, { ara: 'satranç' }],
    ['sirketler', companies.generateMetadata, { sehir: 'Van' }],
  ])('%s: süzgeçli adres noindex, kanonik süzgeçsiz', async (path, generate, search) => {
    const plain = await robots(generate);
    expect(plain.index).toBe(true);
    const filtered = await robots(generate, search);
    expect(filtered.index).toBe(false);
    expect(filtered.canonical).toBe(plain.canonical);
    expect(filtered.canonical.endsWith(`/${path}`)).toBe(true);
  });

  it('boş form gönderimi de dizine girmez', async () => {
    expect((await robots(events.generateMetadata, { ara: '' })).index).toBe(false);
  });

  it('etkinlik: tarih çipi ve uzatılmış pencere dizine girmez (WEB-098)', async () => {
    expect((await robots(events.generateMetadata, { tarih: 'bugun' })).index).toBe(false);
    expect((await robots(events.generateMetadata, { pencere: '2' })).index).toBe(false);
  });
});
