// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { createFormatter, createTranslator } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetImportedEventMockHandler,
  getListImportedEventsMockHandler,
} from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import type { ImportedEventDTO } from '@/lib/api/generated/model';
import { resetServerEnvForTests } from '@/lib/env';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

/** Toplanan etkinliğin arama motoru yüzü (WEB-131, Q-88): metadata, JSON-LD, biten ve kaldırılan kayıt. */
vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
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

const { default: Page, generateMetadata } =
  await import('@/app/[locale]/(public)/etkinlikler/toplanan/[toplanan]/page');
const { importedEventJsonLd } = await import('./seo');
const { toImportedEventView } = await import('./view');

const ID = '0190a000-0000-7000-8000-0000000092a1';
const SITE = 'https://koro.example';
const PAGE_URL = `${SITE}/etkinlikler/toplanan/${ID}`;
const CLUB_URL = `${SITE}/kulupler/robotik`;
const MEDIA = 'https://media.koro.example';

const DTO: ImportedEventDTO = {
  id: ID,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: 'Robotik Atölyesi',
  starts_at: '2026-12-05T13:00:00Z',
  all_day: false,
  category: 'workshop',
  location_text: 'B-204',
  source_url: 'https://kulupler.ornek.edu.tr/etkinlik/1',
  source_host: 'kulupler.ornek.edu.tr',
  source_kind: 'web',
  source_handle: 'kulupler.ornek.edu.tr',
  first_seen_at: '2026-11-20T09:00:00Z',
  university_id: '0190a000-0000-7000-8000-0000000092f1',
  club: { id: '0190a000-0000-7000-8000-0000000092c1', name: 'Robotik Kulübü', slug: 'robotik' },
};

const params = (toplanan = ID, locale = 'tr') => Promise.resolve({ locale, toplanan });
const jsonLd = (over: Partial<ImportedEventDTO> = {}, clubUrl: string | undefined = CLUB_URL) =>
  JSON.parse(
    JSON.stringify(
      importedEventJsonLd(toImportedEventView({ ...DTO, ...over })!, PAGE_URL, clubUrl),
    ),
  ) as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T09:00:00Z') });
  vi.stubEnv('KORO_PUBLIC_SITE_URL', SITE);
  vi.stubEnv('KORO_PUBLIC_MEDIA_ORIGIN', MEDIA);
  vi.stubEnv('KORO_NOINDEX', 'false');
  resetServerEnvForTests();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

describe('metadata', () => {
  it('dizine açık: kanonik, dil alternatifleri, OG; açıklamada kulüp, zaman, yer ve kaynak', async () => {
    server.use(getGetImportedEventMockHandler(DTO));
    const meta = await generateMetadata({ params: params() });
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.alternates).toEqual({
      canonical: PAGE_URL,
      languages: {
        tr: PAGE_URL,
        en: `${SITE}/en/etkinlikler/toplanan/${ID}`,
        'x-default': PAGE_URL,
      },
    });
    expect(meta.description).toBe(
      'Robotik Kulübü · 5 Aralık 2026 16:00 · B-204 · Kaynak: kulupler.ornek.edu.tr',
    );
    expect(meta.openGraph).toMatchObject({ url: PAGE_URL, title: DTO.title });
    expect(meta.openGraph).not.toHaveProperty('images');
  });

  it('OG görseli yalnız kendi medya adresimizdeki afiş kopyası', async () => {
    const url = `${MEDIA}/koro-public/afis/ab12.webp`;
    server.use(getGetImportedEventMockHandler({ ...DTO, image_url: url }));
    expect((await generateMetadata({ params: params() })).openGraph).toMatchObject({
      images: [{ url }],
    });
    server.use(
      getGetImportedEventMockHandler({ ...DTO, image_url: 'https://cdn.baska.example/a.jpg' }),
    );
    expect((await generateMetadata({ params: params() })).openGraph).not.toHaveProperty('images');
  });

  it('KORO_NOINDEX (staging) yine kapatır', async () => {
    vi.stubEnv('KORO_NOINDEX', 'true');
    resetServerEnvForTests();
    server.use(getGetImportedEventMockHandler(DTO));
    expect((await generateMetadata({ params: params() })).robots).toMatchObject({ index: false });
  });

  it('biten etkinlik açılır ama dizine girmez', async () => {
    server.use(getGetImportedEventMockHandler({ ...DTO, ended: true }));
    expect((await generateMetadata({ params: params() })).robots).toEqual({
      index: false,
      follow: true,
    });
  });
});

describe('yok olan kayıt', () => {
  it('kaynağında iptal edilince aynı adreste yalnız iptal başlığı kalır, süre dolunca 404 olur', async () => {
    const path = `/api/v1/imported-events/${ID}`;
    const poster = `${MEDIA}/koro-public/afis/ab12.webp`;
    server.use(getGetImportedEventMockHandler({ ...DTO, image_url: poster }));
    expect((await generateMetadata({ params: params() })).openGraph).toMatchObject({
      title: DTO.title,
      images: [{ url: poster }],
    });

    server.use(
      problem('get', path, {
        status: 404,
        code: 'ingest.source_cancelled',
        title: 'Event cancelled at source',
      }),
    );
    const title = tr.errors.ingest.source_cancelled;
    expect(await generateMetadata({ params: params() })).toEqual({
      title,
      robots: { index: false, follow: true },
    });
    const { container, getByRole } = renderWithProviders(await Page({ params: params() }));
    expect(getByRole('main').id).toBe('main');
    expect(getByRole('heading', { level: 1 }).textContent).toBe(title);
    expect(container.textContent).toBe(title);
    expect(container.querySelector('script, img, a, button, [data-koro-eylem-cubugu]')).toBeNull();

    server.use(problem('get', path, { status: 404, code: 'ingest.not_found' }));
    await expect(generateMetadata({ params: params() })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(Page({ params: params() })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('aynı kodla bile 404 dışındaki hata sayfaya ve metadata’ya iletilir', async () => {
    const error = { status: 503, code: 'ingest.source_cancelled' };
    server.use(problem('get', `/api/v1/imported-events/${ID}`, error));
    await expect(generateMetadata({ params: params() })).rejects.toMatchObject(error);
    await expect(Page({ params: params() })).rejects.toMatchObject(error);
  });

  it('gizli, kaldırılmış ya da silinmiş kayıt (Go 404): metadata ve sayfa 404', async () => {
    server.use(
      problem('get', `/api/v1/imported-events/${ID}`, { status: 404, code: 'ingest.not_found' }),
    );
    await expect(generateMetadata({ params: params() })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(Page({ params: params() })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('biçim dışı kimlik Go’ya gitmeden 404', async () => {
    let calls = 0;
    server.use(
      getGetImportedEventMockHandler(() => {
        calls += 1;
        return DTO;
      }),
      getListImportedEventsMockHandler({ items: [] }),
    );
    await expect(Page({ params: params('../x') })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(calls).toBe(0);
  });
});

describe('biten etkinliğin sayfası (BE-242 `ended`)', () => {
  it('"Sona erdi": kayıt ya da kaynak düğmesi yok, kaynak bağlantısı tek; bildirme yolu kalır', async () => {
    const form = 'https://forms.ornek.edu.tr/kayit';
    server.use(getGetImportedEventMockHandler({ ...DTO, ended: true, registration_url: form }));
    const { container } = renderWithProviders((await Page({ params: params() })) as ReactElement);
    expect(container.textContent).toContain(tr.importedEvents.detail.ended);
    expect(container.querySelector('[data-koro-eylem-cubugu]')).toBeNull();
    expect(container.querySelector(`a[href="${form}"]`)).toBeNull();
    expect(container.querySelectorAll(`a[href="${DTO.source_url}"]`)).toHaveLength(1);
    expect(container.textContent).not.toContain(tr.importedEvents.detail.registerAtSource);
    expect(container.textContent).toContain(tr.importedEvents.detail.reportPrompt);
  });
});

describe('JSON-LD', () => {
  it('düzenleyen kulüp, kaynak sayfa; Koro yok, bilinmeyen alan yok', () => {
    const data = jsonLd({ source_published_at: '2026-11-19T10:00:00Z' });
    expect(data).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: 'Robotik Atölyesi',
      url: PAGE_URL,
      startDate: DTO.starts_at,
      location: 'B-204',
      organizer: { '@type': 'Organization', name: 'Robotik Kulübü', url: CLUB_URL },
      subjectOf: {
        '@type': 'WebPage',
        url: DTO.source_url,
        datePublished: '2026-11-19T10:00:00Z',
      },
    });
    expect(JSON.stringify(data)).not.toMatch(/"Koro"/);
  });

  it('kulüp, yer ve güvenli kaynak adresi yoksa alanları da yok', () => {
    const data = jsonLd({ club: undefined, location_text: undefined, source_url: 'javascript:x' });
    for (const key of ['organizer', 'location', 'subjectOf', 'endDate', 'image', 'eventStatus'])
      expect(data).not.toHaveProperty(key);
  });

  it('saati bilinmeyen gün saatsiz yazılır (Türkiye günü)', () => {
    expect(
      jsonLd({
        all_day: true,
        starts_at: '2026-12-04T21:00:00Z',
        ends_at: '2026-12-06T20:59:00Z',
      }),
    ).toMatchObject({ startDate: '2026-12-05', endDate: '2026-12-06' });
    // Başlangıç saatli, bitiş yalnız gün: Go 23:59 yazar.
    expect(jsonLd({ ends_at: '2026-12-06T20:59:00Z' })).toMatchObject({
      startDate: DTO.starts_at,
      endDate: '2026-12-06',
    });
    expect(jsonLd({ ends_at: '2026-12-05T15:00:00Z' })).toMatchObject({
      endDate: '2026-12-05T15:00:00Z',
    });
  });

  it('sayfada basılır; kaynak adı ve bağlantısı görünür kalır', async () => {
    server.use(getGetImportedEventMockHandler(DTO));
    const { container } = renderWithProviders((await Page({ params: params() })) as ReactElement);
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(ld!.textContent!)).toMatchObject({
      url: PAGE_URL,
      organizer: { name: 'Robotik Kulübü', url: CLUB_URL },
    });
    expect(container.textContent).toContain(DTO.source_host);
    expect(container.querySelector(`a[href="${DTO.source_url}"]`)).not.toBeNull();
  });
});
