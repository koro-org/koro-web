// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getListClubsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import {
  getListCompaniesMockHandler,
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
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  // Pager `href`'i nesne verir (yol + sorgu); ortak taklit yalnız dizgi çizer.
  Link: ({
    href,
    children,
  }: {
    href: string | { pathname: string; query: Record<string, string> };
    children: ReactNode;
  }) => (
    <a
      href={typeof href === 'string' ? href : `${href.pathname}?${new URLSearchParams(href.query)}`}
    >
      {children}
    </a>
  ),
}));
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
const clubs = await import('@/app/[locale]/(public)/kulupler/page');
const companies = await import('@/app/[locale]/(public)/sirketler/page');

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
  renderWithProviders((await resolveServerTree(await Page(props(search)))) as ReactElement);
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
    expect(field.getByLabelText(T.searchEvents)).toHaveProperty('value', 'robotik');
    expect(field.getByLabelText(T.searchEvents).getAttribute('name')).toBe('ara');
    expect(field.getByLabelText(tr.events.category)).toHaveProperty('value', 'workshop');
    expect(field.getByLabelText(tr.events.format)).toHaveProperty('value', 'online');
    expect(field.getByLabelText(tr.public.city)).toHaveProperty('value', 'Ankara');
    expect(field.getByLabelText(T.university)).toHaveProperty('value', UNIVERSITY_ID);
    expect(field.getByLabelText(T.club)).toHaveProperty('value', 'robotik');
    expect(field.getByLabelText(T.from)).toHaveProperty('value', '2026-11-01');
    expect(field.getByLabelText(T.to)).toHaveProperty('value', '2026-12-01');
    expect(form.querySelector('details')?.hasAttribute('open')).toBe(true);
    expect(form.querySelector('[name="sonraki"]')).toBeNull();
  });

  it('süzgeç yokken alanlar kapalı, temizleme bağlantısı yok', async () => {
    await renderPage(events.default);
    const form = screen.getByRole('search', { name: T.label });
    expect(form.querySelector('details')?.hasAttribute('open')).toBe(false);
    expect(screen.queryByRole('link', { name: T.clear })).toBeNull();
    // Hiç etkinlik yok: tek cümle + "Kulüpleri keşfet" (07 §4.10).
    expect(screen.getByText(tr.events.agenda.empty)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: tr.events.agenda.exploreClubs }).getAttribute('href'),
    ).toBe('/kulupler');
  });

  it('yalnız aramada alanlar kapalı kalır, temizleme görünür', async () => {
    await renderPage(clubs.default, { ara: 'satranç' });
    const form = screen.getByRole('search', { name: T.label });
    expect(form.querySelector('details[open]')).toBeNull();
    expect(within(form).getByRole('link', { name: T.clear }).getAttribute('href')).toBe(
      '/kulupler',
    );
  });

  it('kulüp: üniversite ve kategori satır içi; doğrulama yalnız olumlu çip (07 §6.3)', async () => {
    await renderPage(clubs.default, { kategori: 'technology', sahiplenme: 'true' });
    const form = screen.getByRole('search', { name: T.label });
    const chips = within(form).getByRole('group', { name: T.claimed });
    const verified = within(chips).getByRole('link', { name: T.claimedValues.true });
    // Seçili çip tekrar tıklanınca kalkar: bağlantı doğrulama filtresini düşürür, ötekileri korur.
    expect(verified.getAttribute('href')).toBe('/kulupler?kategori=technology');
    expect(within(chips).getAllByRole('link')).toHaveLength(1);
    expect(within(form).getByLabelText(tr.clubs.category)).toHaveProperty('value', 'technology');
    expect(within(form).getByLabelText(T.university)).toBeTruthy();
  });

  it('şirket: arama ve şehir', async () => {
    await renderPage(companies.default, { ara: 'acme', sehir: 'İzmir' });
    const form = screen.getByRole('search', { name: T.label });
    expect(within(form).getByLabelText(T.searchCompanies)).toHaveProperty('value', 'acme');
    expect(within(form).getByLabelText(tr.public.city)).toHaveProperty('value', 'İzmir');
  });

  it('üniversite kataloğu okunamazsa alan düşer, liste açılır', async () => {
    server.use(problem('get', '/api/v1/universities', { status: 503, code: 'unavailable' }));
    await renderPage(events.default);
    expect(screen.queryByLabelText(T.university)).toBeNull();
    expect(screen.getByLabelText(T.searchEvents)).toBeTruthy();
  });
});

describe('boş sonuç ve sayfalama', () => {
  it('filtreli boş sonuç: tek cümle + temizleme (07 §4.10, açıklama yok)', async () => {
    await renderPage(events.default, { ara: 'olmayan' });
    expect(screen.getByText(tr.events.agenda.noResults)).toBeTruthy();
    expect(screen.queryByText(tr.events.agenda.empty)).toBeNull();
    expect(
      screen.getAllByRole('link', { name: T.clear }).map((a) => a.getAttribute('href')),
    ).toEqual(['/etkinlikler', '/etkinlikler']);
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
        return { items: [card('Etkin Şirket', 'etkin')] };
      }),
      getSearchOrgsMockHandler(() => {
        searched = true;
        return { items: [card('Etkin Şirket', 'etkin'), card('Askıdaki Şirket', 'askida')] };
      }),
    );
    await renderPage(companies.default, { ara: 'sirket', sehir: 'Van' });
    expect(screen.getByRole('link', { name: 'Etkin Şirket' })).toBeTruthy();
    expect(screen.queryByText('Askıdaki Şirket')).toBeNull();
    expect(searched).toBe(false);
    expect(queries[0]?.get('q')).toBe('sirket');
    expect(queries[0]?.get('city')).toBe('Van');
    expect(queries[0]?.get('sort')).toBe('name');
    expect(queries[0]?.has('kind')).toBe(false);
  });
});

describe('üniversite sayfasından gelen bağlantı (WEB-070)', () => {
  it('universityClubsPath süzgeçli liste açar: Go süzgeci alır, seçim ve temizleme görünür, dizine girmez', async () => {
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
    const form = screen.getByRole('search', { name: T.label });
    expect(within(form).getByLabelText(T.university)).toHaveProperty('value', UNIVERSITY_ID);
    expect(within(form).getByRole('link', { name: T.clear }).getAttribute('href')).toBe(CLUBS_PATH);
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
