import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { FROZEN_NOW, longNamesURL } from '../playwright.config';
import { COMPANY_ID } from './fixtures';
import { LONG_NAMES_API_PORT } from './global-setup';
import { INQUIRY_REPORT_ID } from './inquiries';
import { fillPattern, listRoutes, ROUTE_SESSIONS, routeParam, SIGNED_OUT_GROUPS } from './routes';
import { expect, SESSION, test } from './test';
import { type FitIssue, measureTextFit } from './text-fit';

/**
 * WEB-206: hiçbir sayfada kelime ya da sayı ortasından bölünmez, metin kutusundan ya da ekrandan taşmaz. Rota
 * envanteri (`routes.ts`) uzun kurum, etkinlik ve kişi adlarıyla (`long-names.ts`; kendi API taklidi ve Next sunucusu)
 * açılır ve sırayla 1280, 1024 ve 390 px'te ölçülür (`text-fit.ts`). 1024 px panelin en dar tablosudur: kenar çubuğu
 * açılınca içerik 768 px'tekinden az yer bulur. "Tablo olarak gör" gibi kapalı bölümler açılır. Kısaltılan metin (`…`)
 * kusur sayılmaz. Veri koşudan koşuya değişmez: isteğe göre tohumlu, önceki isteklerden bağımsız, saat durmuş
 * (`FROZEN_NOW`). Harf genişliği işletim sistemine göre birkaç piksel oynayabilir; sınırda kalan metin düzeltilir.
 */

const widthsOf = (pattern = '') => [1280, 1024, ...(TABLET_ROUTES.has(pattern) ? [768] : []), 390];

/** İki sütunlu düzeni ya da sıkışık tablosu 768 px'te ayrıca ölçülen sayfalar (WEB-204'te kusur orada görüldü). */
const TABLET_ROUTES: ReadonlySet<string> = new Set([
  '/admin/finans/defter',
  '/admin/toplama/cikislar',
  '/admin/toplama/kaynaklar',
  '/etkinlikler/[slug]',
  '/etkinlikler/toplanan/[toplanan]',
  '/etkinliklerim/etkinlik/[slug]',
  '/kulup/[org]/duyurular',
  '/kulup/[org]/etkinlikler/[etkinlik]/kayitlar',
  '/sirket/[org]/duyurular',
  '/sirket/[org]/sonuclar',
]);

/** Yalnız yönlendiren adresler: ölçülecek sayfa yok (`dispatch-drawer.spec.ts`). */
const REDIRECTS: ReadonlySet<string> = new Set([
  '/kulup/[org]/duyurular/gonderimler',
  '/sirket/[org]/duyurular/gonderimler',
]);

/** Ham işlem kodu: kodun okunur adla gösterilmesi ayrı iş (WEB-204 raporu, B9). */
const AUDIT_CODE = {
  text: /^(messaging|identity)\.[a-z_./]+$/,
  reason: 'WEB-204 B9: denetim kaydında ham işlem kodu; okunur ada çevrilince kalkar',
};

/**
 * Bilinen kusurlar: rota, metin ve ticket'ıyla dar yazılır. Artık görülmeyen istisna testi kırar; düzeltme
 * kendi satırını siler.
 */
const KNOWN: readonly { pattern: string; text: RegExp; reason: string }[] = [
  { pattern: '/kulup/[org]/denetim', ...AUDIT_CODE },
  { pattern: '/sirket/[org]/denetim', ...AUDIT_CODE },
  { pattern: '/universite/[org]/denetim', ...AUDIT_CODE },
];

const ROUTES = listRoutes().filter((route) => !REDIRECTS.has(route.pattern));

/** Envanterdeki bir sayfanın ayrı düzeni olan öteki hâlleri. */
const VIEWS: readonly { name: string; path: string }[] = [
  {
    name: 'şirket takvimi, hafta görünümü',
    path: `/sirket/${COMPANY_ID}/etkinlikler?gorunum=hafta`,
  },
  {
    name: 'şikâyet ayrıntısı, şikâyet edilen talep (WEB-203)',
    path: `/admin/moderasyon/sikayetler/${INQUIRY_REPORT_ID}`,
  },
];

test.use({
  baseURL: longNamesURL,
  apiPort: LONG_NAMES_API_PORT,
  reducedMotion: 'reduce',
  // Linux'ta ipuçlu (hinting) harf genişliği macOS'takinden farklı olabilir; kapatınca iki sistem birbirine yaklaşır.
  launchOptions: { args: ['--font-render-hinting=none'] },
});

/** Yazı tipi, akan içerik ve boyut değişimi yerleşti: iki kare sonra ölçülür. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

async function openPage(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  expect(decodeURIComponent(new URL(page.url()).pathname), `${path} yönlendirilmemeli`).toBe(
    decodeURIComponent(path.split('?')[0]!),
  );
  const heading = (await page.locator('h1').first().textContent())?.trim();
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.errorPages.notFound.title);
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.errorPages.error.title);
  await expect(page.locator('main[data-durum]'), `${path} durum ekranı`).toHaveCount(0);
  // Biçem dosyası gelmediyse hiçbir şey bölünmez ve ölçüm boşuna geçer; bu kural `globals.css`'te.
  expect(
    await page.evaluate(() => getComputedStyle(document.body).overflowWrap),
    `${path} biçemsiz açılmamalı`,
  ).toBe('anywhere');
  await page.evaluate(() => {
    for (const details of document.querySelectorAll('main details')) {
      (details as HTMLDetailsElement).open = true;
    }
  });
}

test('envanter: istisnalar ve 768 px listesi güncel', () => {
  const patterns = new Set(ROUTES.map((route) => route.pattern));
  expect(ROUTES.length).toBeGreaterThan(200);
  expect(
    [...TABLET_ROUTES, ...KNOWN.map((known) => known.pattern)].filter((p) => !patterns.has(p)),
    'envanterde olmayan rota',
  ).toEqual([]);
});

/** Sayfayı bir kez açar, her genişlikte ölçer; `KNOWN` dışındaki bulgu ve eskimiş istisna testi düşürür. */
async function measure(page: Page, path: string, pattern?: string) {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPage(page, path);
  const known = KNOWN.filter((entry) => entry.pattern === pattern);
  const seen = new Set<string>();
  const issues: (FitIssue & { width: number })[] = [];
  for (const width of widthsOf(pattern)) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await settle(page);
    for (const issue of await page.evaluate(measureTextFit)) {
      const match = known.find((entry) => entry.text.test(issue.text));
      if (match) seen.add(match.reason);
      else issues.push({ width, ...issue });
    }
  }
  expect(issues, `${path}: bölünen ya da taşan metin`).toEqual([]);
  expect(
    known.map((entry) => entry.reason).filter((reason) => !seen.has(reason)),
    `${path}: eskimiş istisna (KNOWN'dan sil)`,
  ).toEqual([]);
}

test.describe('metin sığar', () => {
  // Sayfalar bağımsız: işçilere ve CI parçalarına tek tek dağılır.
  test.describe.configure({ mode: 'parallel' });
  for (const { pattern, group } of ROUTES) {
    test(pattern, async ({ page, context }) => {
      if (!SIGNED_OUT_GROUPS.includes(group)) {
        const session = ROUTE_SESSIONS[pattern];
        await context.setExtraHTTPHeaders({
          cookie: session ? `__Host-koro_session=${session}` : SESSION,
        });
      }
      await measure(page, fillPattern(pattern, routeParam), pattern);
    });
  }
  for (const { name, path } of VIEWS) {
    test(name, async ({ page, context }) => {
      await context.setExtraHTTPHeaders({ cookie: SESSION });
      await measure(page, path);
    });
  }
});
