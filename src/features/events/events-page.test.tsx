// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getListUniversitiesMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListImportedEventsMockHandler } from '@/lib/api/generated/endpoints/ingest/ingest.msw';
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

const { default: Page } = await import('@/app/[locale]/(public)/etkinlikler/page');

const UNIVERSITY_ID = '0192f0a4-1111-7000-8000-00000000000a';
const IMPORTED_ID = '0192f0a4-3333-7000-8000-000000000003';
// Çarşamba 2 Aralık 2026, 13:00 (Türkiye).
const NOW = Date.parse('2026-12-02T10:00:00Z');

const koro = (id: string, title: string, startsAt: string) =>
  publicEvent({ event_id: id, slug: id, title, starts_at: startsAt }) as never;

async function renderPage(search: Record<string, string> = {}) {
  const page = await Page({
    params: Promise.resolve({ locale: 'tr' }),
    searchParams: Promise.resolve(search),
  });
  renderWithProviders((await resolveServerTree(page)) as ReactElement);
}

beforeEach(() => {
  resetCacheCalls();
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  server.use(getListUniversitiesMockHandler({ items: [] }));
});
afterEach(() => vi.restoreAllMocks());

describe('/etkinlikler (WEB-098)', () => {
  it('Koro ve toplanan etkinlikler tek listede, gün başlıklarıyla; kartta düğme yok', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      getListEventsMockHandler(({ request }) => {
        const query = new URL(request.url).searchParams;
        queries.push(query);
        if (query.get('limit') === '1') return { items: [] };
        return {
          items: [
            koro('a', 'Sürmekte olan sergi', '2026-11-30T09:00:00Z'),
            koro('b', 'Go atölyesi', '2026-12-03T15:00:00Z'),
            koro('c', 'Hafta sonu gezisi', '2026-12-05T06:00:00Z'),
          ],
        };
      }),
      getListImportedEventsMockHandler(({ request }) =>
        new URL(request.url).searchParams.get('limit') === '1'
          ? { items: [] }
          : {
              items: [
                {
                  id: IMPORTED_ID,
                  kind: 'imported',
                  label: 'Otomatik toplandı',
                  ended: false,
                  title: 'Kariyer söyleşisi',
                  starts_at: '2026-12-02T12:00:00Z',
                  all_day: false,
                  category: 'talk',
                  source_url: 'https://www.instagram.com/p/abc/',
                  source_host: 'instagram.com',
                  source_kind: 'instagram',
                  source_handle: 'ornekkulup',
                  first_seen_at: '2026-11-20T09:00:00Z',
                  university_id: UNIVERSITY_ID,
                },
              ],
            },
      ),
    );
    await renderPage();

    expect(screen.getByRole('heading', { level: 1, name: tr.events.listTitle })).toBeTruthy();
    // Gün başlığı (S1 `koro-hafta__gun-ad`): ad, tarih ve sayı; kart ızgarası başlıkla adlanır.
    const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(days).toEqual([
      'Bugün Çarşamba, 2 Aralık 2 etkinlik',
      'Yarın Perşembe, 3 Aralık 1 etkinlik',
      'Cumartesi 5 Aralık 1 etkinlik',
    ]);
    const today = screen.getByRole('list', { name: /^Bugün/ });
    expect(
      within(today)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Sürmekte olan sergi', 'Kariyer söyleşisi']);
    expect(within(today).getByText('Instagram')).toBeTruthy();
    expect(screen.queryByText('Otomatik toplandı')).toBeNull();
    expect(within(today).queryAllByRole('button')).toHaveLength(0);
    expect(within(today).getByText(tr.koro.event.ongoing)).toBeTruthy();
    expect(queries[0]?.has('starts_to')).toBe(false);
    expect(queries[0]?.has('starts_from')).toBe(false);
    // Pencerenin ardında kayıt yok: "Daha fazla göster" yok.
    expect(screen.queryByRole('link', { name: tr.events.agenda.more })).toBeNull();
  });

  it('gün seçilmedikçe Yarın korunur, elle seçilen tarih eski çipi gönderimden çıkarır', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage({ tarih: 'yarin' });
    const form = screen.getByRole<HTMLFormElement>('search');
    const formData = new FormData(form);
    expect(formData.get('tarih')).toBe('yarin');
    const from = within(form).getByLabelText<HTMLInputElement>(tr.public.filters.fromDate);
    from.value = '2026-11-28';
    const data = new FormData(form);
    form.dispatchEvent(Object.assign(new Event('formdata'), { formData: data }));
    expect(data.has('tarih')).toBe(false);
    expect(data.get('baslangic')).toBe('2026-11-28');
  });

  it('Yarın ardından özel 28 Kasım seçimi o günün bitmiş etkinliğini gerçek gününde gösterir', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      getListUniversitiesMockHandler({
        items: [{ university_id: UNIVERSITY_ID, name: 'ODTÜ' }],
      } as never),
      getListEventsMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return {
          items: [
            publicEvent({
              title: 'Doğaçlama tiyatro',
              starts_at: '2026-11-28T15:00:00Z',
              ends_at: '2026-11-28T17:00:00Z',
            }) as never,
          ],
        };
      }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage({
      tarih: 'yarin',
      baslangic: '2026-11-28',
      bitis: '2026-11-28',
      universite: UNIVERSITY_ID,
    });
    expect(queries.map((q) => Object.fromEntries(q))).toEqual([
      {
        starts_from: '2026-11-28',
        starts_to: '2026-11-28',
        university_id: UNIVERSITY_ID,
        limit: '100',
      },
    ]);
    const past = screen.getByRole('list', { name: /^Cumartesi 28 Kasım/ });
    expect(within(past).getByRole('link', { name: 'Doğaçlama tiyatro' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: /^Bugün/ })).toBeNull();
    const dates = screen.getByRole('group', { name: tr.public.filters.dates.label });
    expect(dates.querySelector('[aria-current]')).toBeNull();
    expect(
      screen.getByRole('link', { name: '28 Kasım 2026 filtresini kaldır' }).getAttribute('href'),
    ).toBe(`/etkinlikler?universite=${UNIVERSITY_ID}`);
    expect(
      within(dates).getByRole('link', { name: tr.public.filters.dates.all }).getAttribute('href'),
    ).toBe(`/etkinlikler?universite=${UNIVERSITY_ID}`);
    expect(
      within(dates).getByRole('link', { name: tr.public.filters.dates.today }).getAttribute('href'),
    ).toBe(`/etkinlikler?universite=${UNIVERSITY_ID}&tarih=bugun`);
  });

  it('tarih çipi aralığı okur, seçili çip işaretli; çip aralığında devam bağlantısı yok', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      getListEventsMockHandler(({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return { items: [koro('c', 'Hafta sonu gezisi', '2026-12-05T06:00:00Z')] };
      }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage({ tarih: 'hafta-sonu' });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.get('starts_from')).toBe('2026-12-05');
    expect(queries[0]?.get('starts_to')).toBe('2026-12-06');
    const chip = screen.getByRole('link', { name: tr.public.filters.dates.weekend });
    expect(chip.getAttribute('aria-current')).toBe('true');
    expect(screen.queryByRole('link', { name: tr.events.agenda.more })).toBeNull();
  });

  it('pencerede etkinlik yok ama sonrasında var: "Bu tarihlerde etkinlik yok." ve tek "Daha fazla göster"', async () => {
    server.use(
      getListEventsMockHandler(({ request }) =>
        new URL(request.url).searchParams.get('limit') === '1'
          ? { items: [koro('z', 'Bahar şenliği', '2027-04-01T09:00:00Z')] }
          : { items: [] },
      ),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage();
    expect(screen.getByText(tr.events.agenda.emptyWindow)).toBeTruthy();
    const more = screen.getAllByRole('link', { name: tr.events.agenda.more });
    expect(more).toHaveLength(1);
    expect(more[0]!.getAttribute('href')).toBe('/etkinlikler?pencere=2');
  });
});

describe('/etkinlikler arama ve kaynak kapsamı (WEB-181)', () => {
  const S = tr.events.agenda.scope;
  const K = tr.public.searchScope;

  it('mobil-kulup-arama: aramada "Kulüpler" metni ve üniversiteyi taşır; bulunulan bölüm bağlantı değil', async () => {
    server.use(
      getListUniversitiesMockHandler({
        items: [{ university_id: UNIVERSITY_ID, name: 'ODTÜ' }],
      } as never),
      getListEventsMockHandler({ items: [] }),
    );
    await renderPage({ ara: 'Müzik', universite: UNIVERSITY_ID, kategori: 'workshop' });
    const nav = screen.getByRole('navigation', { name: K.label });
    expect(nav.textContent).toContain('“Müzik” araması');
    expect(within(nav).getByRole('link', { name: K.clubs }).getAttribute('href')).toBe(
      `/kulupler?ara=M%C3%BCzik&universite=${UNIVERSITY_ID}`,
    );
    expect(within(nav).queryByRole('link', { name: K.events })).toBeNull();
    expect(
      within(nav).getByText(K.events).closest('[aria-current]')?.getAttribute('aria-current'),
    ).toBe('page');
  });

  it('arama yokken bölüm seçimi çizilmez', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage({ universite: UNIVERSITY_ID });
    expect(screen.queryByRole('navigation', { name: K.label })).toBeNull();
  });

  it('E5: aramada yalnız Koro etkinlikleri olduğu söylenir; bağlantı uyumsuz süzgeçleri kaldırır, okul ve günü korur', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler(() => {
        throw new Error('listImportedEvents çağrılmamalı');
      }),
    );
    await renderPage({
      ara: 'Robotik',
      kategori: 'workshop',
      sehir: 'Ankara',
      universite: UNIVERSITY_ID,
      baslangic: '2026-12-07',
      bitis: '2026-12-09',
    });
    expect(screen.getByText(S.koroOnly)).toBeTruthy();
    expect(screen.getByRole('link', { name: S.showImported }).getAttribute('href')).toBe(
      `/etkinlikler?universite=${UNIVERSITY_ID}&baslangic=2026-12-07&bitis=2026-12-09`,
    );
    // Boş sonuç olağan boş durumdur, kapsam notu onun üstündedir.
    expect(screen.getByText(tr.events.agenda.noResults)).toBeTruthy();
  });

  it('E5: tarih çipi korunur (gün aralığı değil, çip)', async () => {
    server.use(getListEventsMockHandler({ items: [] }));
    await renderPage({ ara: 'Robotik', tarih: 'yarin' });
    expect(screen.getByRole('link', { name: S.showImported }).getAttribute('href')).toBe(
      '/etkinlikler?tarih=yarin',
    );
  });

  it('E5: iki kaynak da okunduysa not yok', async () => {
    server.use(
      getListEventsMockHandler({ items: [] }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await renderPage({ universite: UNIVERSITY_ID, tarih: 'yarin' });
    expect(screen.queryByText(S.koroOnly)).toBeNull();
    expect(screen.queryByText(S.importedFailed)).toBeNull();
  });

  it('E5: toplanan kaynak kesilince "Bazı duyurular yüklenemedi" ve Tekrar dene; Koro etkinlikleri görünür', async () => {
    server.use(
      getListEventsMockHandler({ items: [koro('a', 'Robot yarışması', '2026-12-02T15:00:00Z')] }),
      problem('get', '/api/v1/imported-events', { status: 503, code: 'unavailable' }),
    );
    await renderPage();
    const status = screen.getByRole('status');
    expect(status.textContent).toContain(S.importedFailed);
    expect(within(status).getByRole('button', { name: tr.errorPages.retry })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Robot yarışması' })).toBeTruthy();
  });
});
