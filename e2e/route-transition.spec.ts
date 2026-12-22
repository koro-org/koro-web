import { randomUUID } from 'node:crypto';

import type { Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, COMPANY_ID } from './fixtures';
import { MOCK_API_PORT } from './global-setup';
import { expect, SESSION, test } from './test';

/**
 * WEB-199: sayfanın içeriği React'in akış kuyruğundayken (iskelet ekranda, içerik geldi ama daha yerine konmadı)
 * başka sayfaya geçilince eski sayfa yenisinin altında görünmez. Next ayrılınan sayfayı gizli `<Activity>`'de tutar;
 * React yalnız iskeleti gizliyor, ardından yerine konan içerik 115–290 ms açıkta kalıyordu (`globals.css`
 * `main ~ main`, `src/components/shell/segment-frame.tsx`).
 *
 * Yarış zamana bırakılmaz: Go yanıtı bekletilir, içerik `div[hidden]#S:…`'de sıradayken bağlantıya basılır ve eski
 * sayfanın gizlendiği anda sıradaki içerik React'in kendi betiğiyle yerine konur (`$RV($RB)`; zamanlayıcının o ana
 * denk gelmesi). O içerik, başlıklar ve üst çubuk her DOM değişiminde ölçülür: bir an görünmek de kusurdur.
 */
type Fizz = { $RT: number; $RB: Element[]; $RV: (queue: Element[]) => void };
type Seen = { h1: string[]; mains: number; headers: number; late: string[] };
type Probe = { seen: Seen[]; revealedAt?: string };

const company = `/sirket/${COMPANY_ID}`;
const club = `/kulup/${CLUB_ID}`;
const T = tr.org.nav.items;

const siteHeader = (name: string) => (page: Page) =>
  page.getByRole('banner').getByRole('link', { name, exact: true });
const panelMenu = (name: string) => (page: Page) =>
  page
    .getByRole('navigation', { name: tr.panel.nav, exact: true })
    .getByRole('link', { name, exact: true });

type Case = {
  name: string;
  path: string;
  /** Bekletilen Go yolunun parçası. */
  api: string;
  signedIn?: boolean;
  /** Geç gelen parçanın yerini tuttuğu yedek (varsayılan: iskeletin `main`'i). */
  fallback?: string;
  link: (page: Page) => Locator;
  to: RegExp;
};

const CASES: readonly Case[] = [
  {
    name: 'site listesi (loading.tsx) → başka sayfa',
    path: '/kulupler',
    api: '/clubs',
    // Altlık iskelet sırasında görünmez (WEB-211): üst çubuktan geçilir.
    link: siteHeader(tr.site.nav.universities),
    to: /\/universiteler$/,
  },
  {
    name: 'site üst çubuğu ((public) layout) → oturumlu sayfa',
    path: '/',
    api: '/api/v1/me',
    signedIn: true,
    fallback: 'body header',
    link: (page) => page.locator('main a[href="/duyurular"]'),
    to: /\/duyurular$/,
  },
  {
    name: 'panel listesi (loading.tsx) → başka bölüm',
    path: `${company}/siparisler`,
    api: '/orders',
    signedIn: true,
    link: panelMenu(T.discovery),
    to: /\/kesif$/,
  },
  {
    name: 'panel sayfası (sayfanın kökünde Suspense) → başka bölüm',
    path: `${company}/sonuclar`,
    api: '/stats',
    signedIn: true,
    link: panelMenu(T.discovery),
    to: /\/kesif$/,
  },
  {
    name: 'panel ayrıntısı (üst segmentin loading.tsx’i) → aynı bölümün listesi',
    path: `${club}/duyurular/${CLUB_ID}`,
    api: '/posts/',
    signedIn: true,
    link: panelMenu(T.posts),
    to: /\/duyurular$/,
  },
  {
    name: 'bölüm sekmesi (<main> layout’ta, template.tsx) → öteki sekme',
    path: '/duyurular',
    api: '/feed',
    signedIn: true,
    fallback: `#main ul[aria-label="${tr.feed.loading}"]`,
    link: (page) =>
      page
        .getByRole('navigation', { name: tr.feed.nav.label })
        .getByRole('link', { name: tr.feed.nav.saved }),
    to: /\/kaydedilenler$/,
  },
];

async function startProbe(page: Page, fallback: string) {
  await page.evaluate((selector) => {
    const fizz = window as unknown as Fizz;
    const probe: Probe = { seen: [] };
    (window as unknown as { __gecis: Probe }).__gecis = probe;
    const skeleton = document.querySelector(selector)!;
    const visible = (el: Element) =>
      [el, ...el.querySelectorAll('*')].some((node) => node.checkVisibility());
    const shown = (part: string) => [...document.querySelectorAll(part)].filter(visible);
    let late: Element[] = [];
    new MutationObserver(() => {
      if (probe.revealedAt === undefined && !visible(skeleton)) {
        probe.revealedAt = `${skeleton.isConnected ? 'bağlı' : 'sökülmüş'}, sırada ${fizz.$RB.length}`;
        // Sıra: yer tutucu, içeriğin gizli kutusu, …
        late = fizz.$RB.flatMap((el, i) => (i % 2 ? [...el.children] : []));
        fizz.$RV(fizz.$RB);
      }
      probe.seen.push({
        h1: shown('h1').map((el) => el.textContent),
        mains: shown('main').length,
        headers: shown('header:not(main header)').length,
        late: late.filter(visible).map((el) => el.tagName),
      });
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['style', 'hidden', 'class'],
    });
  }, fallback);
}

test.describe('belge akarken başka sayfaya geçiş', () => {
  for (const { name, path, api, signedIn, fallback, link, to } of CASES) {
    test(name, async ({ page, context }) => {
      await page.setViewportSize({ width: 1280, height: 900 }); // panel menüsü açık
      const key = `bekle-${randomUUID()}`;
      const hold = `http://127.0.0.1:${MOCK_API_PORT}/__fixtures/hold/${key}`;
      if (signedIn) await context.setExtraHTTPHeaders({ cookie: `${SESSION}-${key}` });
      expect((await page.request.put(`${hold}?path=${api}`)).status()).toBe(204);
      const pending = fallback ?? 'main[aria-busy="true"]';
      try {
        await page.goto(signedIn ? path : `${path}?ara=${key}`, { waitUntil: 'commit' });
        await expect(page.locator(pending)).toBeVisible();
        // Kök hidrasyonu: öncesinde bağlantı tam sayfa yüklemesi yapar.
        await page.waitForFunction(() =>
          [...document.querySelectorAll('nav a')].some((a) =>
            Object.keys(a).some((prop) => prop.startsWith('__reactProps$')),
          ),
        );
        await expect(link(page)).toBeVisible();
        // Yerine koyma zamanlayıcısı `$RT`'den sayılır; ileri alınır ki geçiş ondan önce olsun. Daha önce gelen
        // parçaların zamanlayıcısı bizimkini de götürmesin diye sıra önce boşalır.
        await page.waitForFunction(() => {
          const fizz = window as unknown as Partial<Fizz>;
          if (typeof fizz.$RT !== 'number' || fizz.$RB?.length) return false;
          fizz.$RT = performance.now() + 60_000;
          return true;
        });
      } finally {
        await page.request.delete(hold);
      }
      await page.waitForFunction(() => {
        const queue = (window as unknown as Partial<Fizz>).$RB;
        return queue !== undefined && queue.length > 0;
      });
      await startProbe(page, pending);
      await link(page).click();
      await expect(page).toHaveURL(to);
      await expect(page.locator('main#main:not([aria-busy="true"])').first()).toBeAttached();

      const probe = await page.evaluate(
        () => (window as unknown as { __gecis?: Probe }).__gecis ?? null,
      );
      expect(probe, 'geçiş aynı belgede (tam sayfa yüklemesi değil)').not.toBeNull();
      expect(probe!.revealedAt, 'içerik eski sayfa gizlenince yerine kondu').toMatch(
        /^bağlı, sırada [1-9]/,
      );
      expect(probe!.seen.filter(({ h1 }) => h1.length > 1)).toEqual([]);
      expect(probe!.seen.filter(({ mains }) => mains > 1)).toEqual([]);
      expect(probe!.seen.filter(({ headers }) => headers > 1)).toEqual([]);
      expect(probe!.seen.filter(({ late }) => late.length > 0)).toEqual([]);
    });
  }
});
