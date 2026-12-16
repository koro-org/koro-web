// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import type { NoticeDTO } from '@/lib/api/generated/model';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { privacyNotice, termsNotice } from '@/test/fixtures/notices';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const locale = vi.hoisted(() => ({ current: 'tr' as 'tr' | 'en' }));

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: locale.current,
      messages: locale.current === 'en' ? en : tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const privacyRoute = await import('@/app/[locale]/(public)/aydinlatma-metni/page');
const termsRoute = await import('@/app/[locale]/(public)/kullanim-kosullari/page');
const { SiteFooter } = await import('@/components/shell/site-footer');
const { LEGAL_PATHS, legalPath, readAudience } = await import('./paths');

const T = tr.legal;
const PUBLISHED_AT = '2026-11-01T09:00:00Z';

function props(kitle?: string | string[], lang: 'tr' | 'en' = 'tr') {
  locale.current = lang;
  return {
    params: Promise.resolve({ locale: lang }),
    searchParams: Promise.resolve(kitle === undefined ? {} : { kitle }),
  };
}

/** Go'nun gördüğü sorgu ve dil kaydedilir. */
function goReturns(items: NoticeDTO[]) {
  const seen: { query: URLSearchParams; language: string | null; cookie: string | null }[] = [];
  server.use(
    getListCurrentNoticesMockHandler(({ request }) => {
      seen.push({
        query: new URL(request.url).searchParams,
        language: request.headers.get('accept-language'),
        cookie: request.headers.get('cookie'),
      });
      return { items };
    }),
  );
  return seen;
}

async function open(page: ReactElement | Promise<ReactElement>) {
  return renderWithProviders((await resolveServerTree(await page)) as ReactElement);
}

beforeEach(() => {
  locale.current = 'tr';
});

describe('legalPath / readAudience', () => {
  it('varsayılan kitle sorgusuz, başka kitle ?kitle=', () => {
    expect(legalPath('privacy_notice')).toBe(LEGAL_PATHS.privacy_notice);
    expect(legalPath('terms_of_use', 'company')).toBe(`${LEGAL_PATHS.terms_of_use}?kitle=company`);
  });

  it('bilinmeyen ya da çoklu kitle all olur', () => {
    expect(readAudience({ kitle: 'student' })).toBe('student');
    expect(readAudience({ kitle: 'herkes' })).toBe('all');
    expect(readAudience({ kitle: ['student', 'company'] })).toBe('all');
    expect(readAudience({})).toBe('all');
  });
});

describe('yayımlı metin', () => {
  it("yalnız Go'nun metni: başlık + hukuki menü, metnin başlığı, sürüm, yürürlük tarihi, gövde; açılır kutu yok", async () => {
    const seen = goReturns([{ ...privacyNotice, published_at: PUBLISHED_AT }]);
    await open(privacyRoute.default(props()));

    expect(screen.getByRole('heading', { level: 1, name: T.nav.privacy_notice })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: T.nav.label });
    expect(
      within(nav).getByRole('link', { name: T.nav.privacy_notice }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/aydinlatma-metni', '/kullanim-kosullari', '/guvenlik', '/urunlerimiz']);
    // h1 menü adı; yayımlanan metnin kendi başlığı altında, sürüm satırının üstünde (A15).
    const title = screen.getByText(privacyNotice.title);
    expect(title.tagName).toBe('P');
    expect(title.nextElementSibling?.textContent).toMatch(/Sürüm 2026\.10\.01/);
    expect(screen.getByText(/Sürüm 2026\.10\.01/)).toBeTruthy();
    const time = document.querySelector('time');
    expect(time?.getAttribute('datetime')).toBe(PUBLISHED_AT);
    expect(time?.textContent).toContain('1 Kasım 2026');
    expect(screen.getByText('Birinci paragraf.')).toBeTruthy();
    expect(screen.getByText('İkinci paragraf.')).toBeTruthy();
    expect(document.querySelector('details')).toBeNull();

    expect(seen[0]?.query.get('audience')).toBe('all');
    expect(seen[0]?.query.get('kind')).toBe('privacy_notice');
    expect(seen[0]?.language).toBe('tr');
    expect(seen[0]?.cookie).toBeNull();
  });

  it("koşullar sayfası kendi türünü ister; kitle Go'ya gider", async () => {
    const seen = goReturns([termsNotice]);
    await open(termsRoute.default(props('company')));
    expect(screen.getByRole('heading', { level: 1, name: T.nav.terms_of_use })).toBeTruthy();
    expect(seen[0]?.query.get('kind')).toBe('terms_of_use');
    expect(seen[0]?.query.get('audience')).toBe('company');
  });

  it('yürürlük tarihi yoksa tarih uydurulmaz', async () => {
    goReturns([privacyNotice]);
    await open(privacyRoute.default(props()));
    expect(document.querySelector('time')).toBeNull();
  });

  it('İngilizce sayfada Türkçeye düşen metin: dil notu; metnin dili kendi dili', async () => {
    const seen = goReturns([privacyNotice]);
    await open(privacyRoute.default(props(undefined, 'en')));
    expect(seen[0]?.language).toBe('en');
    expect(screen.getByText(en.legal.otherLanguage)).toBeTruthy();
    expect(screen.getByText('Birinci paragraf.').parentElement?.getAttribute('lang')).toBe('tr-TR');
  });

  it('metnin kendi dilinde not yok; dizine girer', async () => {
    goReturns([privacyNotice]);
    await open(privacyRoute.default(props()));
    expect(screen.queryByText(T.otherLanguage)).toBeNull();
    const meta = await privacyRoute.generateMetadata(props('student'));
    expect(meta.title).toBe(T.privacy_notice.title);
    expect(meta.robots).toMatchObject({ index: true });
    expect(String(meta.alternates?.canonical)).toMatch(/\/aydinlatma-metni$/);
  });
});

describe('içindekiler (WEB-112)', () => {
  it('en üst düzey başlıklar solda bağlantı; başlıklar çapa kimliğini taşır', async () => {
    goReturns([
      {
        ...privacyNotice,
        body_md: '# Veri sorumlusu\n\nMetin.\n\n## Alt\n\n# Haklarını nasıl kullanırsın',
      },
    ]);
    await open(privacyRoute.default(props()));
    const toc = screen.getByRole('navigation', { name: T.toc });
    expect(
      within(toc)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      ['Veri sorumlusu', '#bolum-1'],
      ['Haklarını nasıl kullanırsın', '#bolum-2'],
    ]);
    expect(screen.getByRole('heading', { level: 2, name: 'Veri sorumlusu' }).id).toBe('bolum-1');
    expect(screen.getByRole('heading', { level: 3, name: 'Alt' }).id).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: 'Haklarını nasıl kullanırsın' }).id).toBe(
      'bolum-2',
    );
  });

  it('başlıksız metinde içindekiler yok', async () => {
    goReturns([privacyNotice]);
    await open(privacyRoute.default(props()));
    expect(screen.queryByRole('navigation', { name: T.toc })).toBeNull();
  });
});

describe('yayımlı metin yok', () => {
  it('boş liste: "henüz yayımlanmadı", koda gömülü metin yok, noindex', async () => {
    goReturns([]);
    await open(termsRoute.default(props()));
    expect(screen.getByRole('heading', { level: 1, name: T.nav.terms_of_use })).toBeTruthy();
    expect(screen.getByText(T.notPublished)).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: T.toc })).toBeNull();
    const meta = await termsRoute.generateMetadata(props());
    expect(meta.robots).toMatchObject({ index: false });
  });

  it('listede başka tür varsa o gösterilmez', async () => {
    goReturns([termsNotice]);
    await open(privacyRoute.default(props()));
    expect(screen.queryByText('Koşullar.')).toBeNull();
    expect(screen.getByText(T.notPublished)).toBeTruthy();
  });

  it.each([
    ['5xx', () => problem('get', '/api/v1/notices/current', { code: 'internal', status: 500 })],
    [
      'hız sınırı',
      () => problem('get', '/api/v1/notices/current', { code: 'rate_limited', status: 429 }),
    ],
    ['ağ hatası', () => http.get('*/api/v1/notices/current', () => HttpResponse.error())],
  ])('%s: metin yok denmez, yüklenemedi denir; noindex', async (_name, handler) => {
    server.use(handler());
    await open(privacyRoute.default(props()));
    expect(screen.getByRole('alert').textContent).toContain(T.unavailable);
    expect(screen.getByRole('link', { name: tr.errorPages.retry }).getAttribute('href')).toBe(
      '/aydinlatma-metni',
    );
    expect(screen.queryByText(T.notPublished)).toBeNull();
    const meta = await privacyRoute.generateMetadata(props());
    expect(meta.robots).toMatchObject({ index: false });
  });
});

describe('SiteFooter', () => {
  it('iki hukuki metin bağlantısı', async () => {
    renderWithProviders(await SiteFooter());
    expect(
      screen.getByRole('link', { name: T.privacy_notice.title }).getAttribute('href'),
    ).toContain(LEGAL_PATHS.privacy_notice);
    expect(screen.getByRole('link', { name: T.terms_of_use.title }).getAttribute('href')).toContain(
      LEGAL_PATHS.terms_of_use,
    );
  });
});
