import type { Locator, Page, Response } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  ANON_PROFILE_ID,
  CLUB_ID,
  COMPANY_ID,
  CONVERSATION_ID,
  EVENT_ID,
  MFA_SETUP_SESSION_VALUE,
  MFA_VERIFY_SESSION_VALUE,
  RECORD_ID,
  REPORT_QUEUE_NAMES,
  UNIVERSITY_ID,
} from './fixtures';
import { INQUIRIES_SESSION_VALUE } from './inquiries';
import { expect, loadedMain, PLAIN_SESSION, SESSION, test } from './test';

/**
 * Panel sayfalarının çerçevesi (WEB-193): dört panelde de sıra sayfa başlığı → sekmeler → içerik. Aynı bölümün bütün
 * sekmelerinde başlık ve şerit aynı yerdedir (sekme değişince oynamaz); içerik şeride yapışmaz. Erişim yok, iki adımlı
 * doğrulama ve bulunamadı hâlleri aynı çerçeveyi kullanır. Kayıt ayrıntısında da bölüm adı ve şerit listedekiyle aynı
 * yerdedir, kaydın başlığı şeridin altındadır (WEB-196).
 */
const WIDTHS = [1440, 1024, 390];
/** Şerit ile içerik arasında en az boşluk (`PanelSayfa` 24 px; alt piksel payı). */
const MIN_GAP = 20;

const company = `/sirket/${COMPANY_ID}`;
const club = `/kulup/${CLUB_ID}`;
const university = `/universite/${UNIVERSITY_ID}`;
const org = tr.org.nav.items;
const admin = tr.admin.nav.items;

/** Bölümün adı (h1), ilk sekmesinin adresi ve gerekirse oturum değeri; öteki sekmeler şeridin kendisinden okunur. */
const SECTIONS: readonly [name: string, first: string, session?: string][] = [
  [org.events, `${company}/etkinlikler`],
  [org.sponsorship, `${company}/teklifler`],
  [org.posts, `${company}/duyurular`],
  [org.discovery, `${company}/kesif`],
  // Mesajlar'ın sekmeleri yalnız kurumlar arası yazışma açıkken (WEB-189).
  [org.messages, `${company}/konusmalar`, INQUIRIES_SESSION_VALUE],
  [org.finance, `${company}/faturalar`],
  [org.settings, `${company}/profil`],
  [org.events, `${club}/etkinlikler`],
  [org.members, `${club}/uyeler`],
  [org.posts, `${club}/duyurular`],
  [org.sponsorship, `${club}/teklifler`],
  [org.finance, `${club}/odemeler`],
  [org.settings, `${club}/profil`],
  [org.approvals, `${university}/teklif-onaylari`],
  [org.sponsorship, `${university}/teklifler`],
  [org.finance, `${university}/odemeler`],
  [org.settings, `${university}/profil`],
  [admin.verification, '/admin/ogrenci-belgeleri'],
  [admin.moderation, '/admin/moderasyon/inceleme'],
  [admin.orgs, '/admin/kuruluslar'],
  [admin.payments, '/admin/finans/odemeler'],
  [admin.refunds, '/admin/finans/iadeler'],
  [admin.parties, '/admin/finans/yasal-taraflar'],
  [admin.audit, '/admin/denetim'],
  [admin.settings, '/admin/platform-rolleri'],
];

/** İlk sekmesi bölümle aynı adı taşıyan, şeritte "Tümü" yazan bölümler (WEB-200). */
const ALL_TAB_SECTIONS: readonly string[] = [
  `${company}/duyurular`,
  `${club}/etkinlikler`,
  `${club}/uyeler`,
  `${club}/duyurular`,
  '/admin/kuruluslar',
  '/admin/finans/odemeler',
];

/**
 * Ayrıntı sayfaları: bölümün adı, listesi (seçili sekme) ve kayıt. Org panelinde kayıt kimliği yerine org'un kimliği
 * (`e2e/routes.ts`: taklit sahipliği ona çevirir).
 */
const DETAILS: readonly [name: string, list: string, detail: string][] = [
  [org.sponsorship, `${company}/teklifler`, `/${COMPANY_ID}`],
  [org.sponsorship, `${company}/siparisler`, `/${COMPANY_ID}`],
  [org.sponsorship, `${company}/siparisler`, `/${COMPANY_ID}/odeme`],
  [org.sponsorship, `${company}/haklar`, `/${COMPANY_ID}`],
  [org.sponsorship, `${company}/iade-talepleri`, `/${COMPANY_ID}`],
  [org.discovery, `${company}/kesif`, `/${ANON_PROFILE_ID}`],
  [org.discovery, `${company}/kesif/iletisim-talepleri`, `/${COMPANY_ID}`],
  [org.discovery, `${company}/kesif/erisim-verenler`, `/${COMPANY_ID}`],
  [org.events, `${company}/etkinlikler/takip`, `/${COMPANY_ID}`],
  [org.posts, `${company}/duyurular`, `/${COMPANY_ID}`],
  [org.posts, `${company}/duyurular/kitleler`, `/${COMPANY_ID}`],
  [org.finance, `${company}/faturalar`, `/${COMPANY_ID}`],
  [org.finance, `${company}/yasal`, `/${COMPANY_ID}`],
  [org.members, `${club}/uyeler`, `/${CLUB_ID}`],
  [org.posts, `${club}/duyurular`, `/${CLUB_ID}`],
  [org.posts, `${club}/duyurular/kitleler`, `/${CLUB_ID}`],
  [org.sponsorship, `${club}/teklifler`, `/${CLUB_ID}`],
  [org.sponsorship, `${club}/satislar`, `/${CLUB_ID}`],
  [org.sponsorship, `${club}/satislar/iade-talepleri`, `/${CLUB_ID}`],
  [org.finance, `${club}/odemeler/hakedisler`, `/${CLUB_ID}`],
  [org.sponsorship, `${university}/satislar`, `/${UNIVERSITY_ID}`],
  [org.finance, `${university}/faturalar`, `/${UNIVERSITY_ID}`],
];

/**
 * Şeritsiz kalan alt sayfalar: oluşturma formları (koro-design `duyuru-yaz.html`) ve yönetim panelinin ayrıntıları
 * (karar ilk ekranda kalır, `admin-application.spec.ts`).
 */
const WITHOUT_STRIP: readonly [name: string, path: string][] = [
  [org.posts, `${company}/duyurular/yeni`],
  [org.posts, `${club}/duyurular/hedefli`],
  [org.events, `${club}/etkinlikler/yeni`],
  [org.sponsorship, `${university}/teklifler/yeni`],
  [admin.orgs, `/admin/kuruluslar/${COMPANY_ID}`],
  [admin.payments, `/admin/finans/odemeler/${RECORD_ID}`],
];

const session = (value: string) => ({ cookie: `__Host-koro_session=${value}` });

type Frame = { heading: number[]; tabs: number[] };

/** Öğenin yeri: sol, üst, genişlik, yükseklik. */
async function boxOf(locator: Locator) {
  const b = (await locator.boundingBox())!;
  return [b.x, b.y, b.width, b.height].map(Math.round) as [number, number, number, number];
}

/** Başlığın ve şeridin yeri (sol, üst, genişlik/yükseklik); içerik şeridin altında ve aralıklı. */
async function frame(main: Locator, strip: Locator, at: string): Promise<Frame> {
  const heading = await boxOf(main.locator('[data-slot="bolum-adi"]'));
  const tabs = await boxOf(strip);
  expect(tabs[1], `${at}: şerit başlığın altında`).toBeGreaterThanOrEqual(heading[1] + heading[3]);
  // Şeridin altındaki ilk görünür metin ya da denetim.
  const gap = await main.evaluate((root, bottom) => {
    const strip = root.querySelector('[data-slot="bolum-basligi"] [data-slot="link-tabs"]')!;
    let first = Infinity;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const el = walker.currentNode as HTMLElement;
      if (!(strip.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const r = el.getBoundingClientRect();
      // Geniş ekranda eylem başlığın sağındadır (DOM'da şeritten sonra gelir).
      if (r.width < 2 || r.height < 2 || r.bottom <= bottom) continue;
      if (getComputedStyle(el).position === 'absolute') continue;
      first = Math.min(first, r.top - bottom);
    }
    return first;
  }, tabs[1] + tabs[3]);
  expect(gap, `${at}: içerik şeride yapışık`).toBeGreaterThanOrEqual(MIN_GAP);
  return { heading, tabs };
}

/**
 * Sunucu başlığı, sekmeleri ve menüyü bir kez gönderir (WEB-189). Yedekli gönderim (`Suspense` sınırı) onları önce
 * sorgusuz çizip sonra sökerek yenisiyle değiştirir: başlık bir an ekrandan kalkar, sorgulu sekmede yanlış sekme
 * seçili görünür. Yanıtın kendisi sayılır, zamanlamaya bağlı değil. `loading.tsx`'li sayfada iskeletin `main`'i de
 * kendi başlığını taşır.
 */
async function expectSentOnce(response: Response | null, at: string) {
  const html = await response!.text();
  const count = (part: string) => html.split(part).length - 1;
  expect(count('data-slot="bolum-basligi"'), `${at}: başlık bir kez`).toBe(
    count('<main id="main"'),
  );
  expect(count(`<nav aria-label="${tr.panel.nav}"`), `${at}: menü bir kez`).toBe(1);
}

async function hrefsOf(strip: Locator) {
  return strip
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')!.replace(/^\/tr(?=\/)/, '')));
}

test.describe('sekme değişince başlık ve sekmeler yerinde kalır', () => {
  test.describe.configure({ mode: 'parallel' });
  test.use({ signedIn: true });

  for (const [name, first, sessionValue] of SECTIONS) {
    test(first, async ({ page, context }) => {
      if (sessionValue) await context.setExtraHTTPHeaders(session(sessionValue));
      const expected = new Map<number, Frame>();
      let hrefs = [first];
      for (let i = 0; i < hrefs.length; i += 1) {
        const href = hrefs[i]!;
        await page.setViewportSize({ width: WIDTHS[0]!, height: 900 });
        await expectSentOnce(await page.goto(href), href);
        const main = await loadedMain(page);
        const strip = main.getByRole('navigation', { name, exact: true });
        await expect(main.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
        await expect(strip, `${href}: tek şerit`).toHaveCount(1);
        await expect(strip.locator('[aria-current="page"]')).toHaveCount(1);
        if (i === 0) {
          hrefs = await hrefsOf(strip);
          expect(hrefs.length, `${name}: sekmeler`).toBeGreaterThan(1);
          expect(hrefs[0]).toBe(first);
          // Bölümün adı sekmede yinelenmez (WEB-200): yerine "Tümü" yazar; sayfada ikinci "Tümü" sekmesi yok, belge
          // başlığı bölümün adıyla kalır.
          await expect(strip.getByRole('link', { name, exact: true })).toHaveCount(0);
          const all = { name: tr.panel.allTab, exact: true };
          if (ALL_TAB_SECTIONS.includes(first)) {
            await expect(strip.getByRole('link', all)).toHaveAttribute('aria-current', 'page');
            await expect(main.getByRole('link', all)).toHaveCount(1);
            await expect(page).toHaveTitle(new RegExp(`^${name}`));
          } else {
            await expect(strip.getByRole('link', all)).toHaveCount(0);
          }
        }
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          const at = `${href} (${width} px)`;
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            `${at}: yatay kaydırma`,
          ).toBeLessThanOrEqual(width);
          const seen = await frame(main, strip, at);
          const before = expected.get(width);
          if (before) expect(seen, `${at}: başlık ya da şerit yer değiştirdi`).toEqual(before);
          else expected.set(width, seen);
        }
      }
    });
  }

  test('Mesajlar: konuşma ve talep açıkken başlık ve şerit yerinde (WEB-189)', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(INQUIRIES_SESSION_VALUE));
    const expected = new Map<number, Frame>();
    for (const path of [
      `${company}/konusmalar`,
      `${company}/konusmalar/${CONVERSATION_ID}`,
      `${company}/konusmalar/kulupler/${COMPANY_ID}`,
    ]) {
      await page.goto(path);
      const main = await loadedMain(page);
      const strip = main.getByRole('navigation', { name: org.messages, exact: true });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const seen = await frame(main, strip, `${path} (${width} px)`);
        expect(seen, `${path} (${width} px)`).toEqual(expected.get(width) ?? seen);
        expected.set(width, seen);
      }
    }
  });

  test('Talepler: liste ve talep aynı başlığın altında (WEB-189)', async ({ page, context }) => {
    await context.setExtraHTTPHeaders(session(INQUIRIES_SESSION_VALUE));
    for (const [panel, id] of [
      [club, CLUB_ID],
      [university, UNIVERSITY_ID],
    ] as const) {
      const expected = new Map<number, number[]>();
      for (const path of [`${panel}/talepler`, `${panel}/talepler/${id}`]) {
        await page.goto(path);
        const main = await loadedMain(page);
        const heading = main.getByRole('heading', { level: 1, name: org.inquiries, exact: true });
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          const at = `${path} (${width} px)`;
          const box = (await heading.boundingBox())!;
          const seen = [box.x, box.y, box.width, box.height].map(Math.round);
          expect(seen, at).toEqual(expected.get(width) ?? seen);
          expected.set(width, seen);
          // Başlıktan sonraki ilk görünen bölüm başlığa yapışmaz.
          const top = await main.evaluate((root) => {
            const page = root.querySelector('[data-slot="panel-sayfa"]')!;
            const [head, content] = [...page.children] as [Element, Element];
            return content.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
          });
          expect(top, `${at}: içerik başlığa yapışık`).toBeGreaterThanOrEqual(MIN_GAP);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            at,
          ).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  test('Ana sayfa ve Sonuçlar: başlık aynı yerde, içerik yapışmaz (WEB-197)', async ({ page }) => {
    for (const panel of [club, company]) {
      const expected = new Map<number, number[]>();
      for (const [name, path] of [
        [org.home, panel],
        [org.results, `${panel}/sonuclar`],
      ] as const) {
        await page.setViewportSize({ width: WIDTHS[0]!, height: 900 });
        await page.goto(path);
        const main = await loadedMain(page);
        const heading = main.getByRole('heading', { level: 1, name, exact: true });
        await expect(
          page
            .getByRole('navigation', { name: tr.panel.nav, exact: true })
            .getByRole('link', { name, exact: true }),
          path,
        ).toHaveAttribute('aria-current', 'page');
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          const at = `${path} (${width} px)`;
          const [x, y, , height] = await boxOf(heading);
          expect([x, y, height], at).toEqual(expected.get(width) ?? [x, y, height]);
          expected.set(width, [x, y, height]);
          const gap = await main.evaluate((root) => {
            const [head, content] = [
              ...root.querySelector('[data-slot="panel-sayfa"]')!.children,
            ] as [Element, Element];
            return content.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
          });
          expect(gap, `${at}: içerik başlığa yapışık`).toBeGreaterThanOrEqual(MIN_GAP);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            `${at}: yatay kaydırma`,
          ).toBeLessThanOrEqual(width);
        }
      }
    }
  });

  test('kulüp ana sayfası: 1280×800’de sıradaki etkinlik ve sayılar kaydırmadan görünür (WEB-197)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(club);
    const main = await loadedMain(page);
    const H = tr.club.home;
    for (const name of [H.siradaki.baslik, H.sayilar.baslik]) {
      await expect(main.getByRole('region', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
  });

  for (const [name, list, record] of DETAILS) {
    test(`ayrıntı: ${list}${record}`, async ({ page }) => {
      const expected = new Map<number, Frame>();
      for (const href of [list, list + record]) {
        await page.setViewportSize({ width: WIDTHS[0]!, height: 900 });
        await page.goto(href);
        const main = await loadedMain(page);
        const strip = main.getByRole('navigation', { name, exact: true });
        await expect(strip, `${href}: tek şerit`).toHaveCount(1);
        const detail = href !== list;
        // Seçili sekme iki sayfada da listeninki; ayrıntıda sayfanın kendisi değil, üstü.
        await expect(strip.locator('[aria-current]')).toHaveAttribute(
          'aria-current',
          detail ? 'true' : 'page',
        );
        expect(
          await strip
            .locator('[aria-current]')
            .evaluate((a) => a.getAttribute('href')!.replace(/^\/tr(?=\/)/, '')),
        ).toBe(list);
        const heading = main.getByRole('heading', { level: 1 });
        await expect(heading, `${href}: tek h1`).toHaveCount(1);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          const at = `${href} (${width} px)`;
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            `${at}: yatay kaydırma`,
          ).toBeLessThanOrEqual(width);
          const seen = await frame(main, strip, at);
          if (!detail) {
            expected.set(width, seen);
            continue;
          }
          expect(seen, `${at}: bölüm adı ya da şerit yer değiştirdi`).toEqual(expected.get(width));
          const [, top] = await boxOf(heading);
          expect(top, `${at}: kaydın başlığı şeridin altında`).toBeGreaterThanOrEqual(
            seen.tabs[1]! + seen.tabs[3]! + MIN_GAP,
          );
        }
      }
    });
  }

  test('oluşturma formlarında ve yönetim ayrıntılarında bölüm şeridi yok', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [name, path] of WITHOUT_STRIP) {
      await page.goto(path);
      const main = await loadedMain(page);
      await expect(main.getByRole('heading', { level: 1 }), path).toHaveCount(1);
      await expect(main.getByRole('navigation', { name, exact: true }), path).toHaveCount(0);
    }
  });

  test('etkinlik yönetimi: ad ve sekmeler bütün alt sayfalarda aynı yerde', async ({ page }) => {
    const base = `${club}/etkinlikler/${EVENT_ID}`;
    const seen: number[][] = [];
    for (const path of ['', '/form', '/kayitlar', '/gorevliler', '/kapi', '/disa-aktarma']) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(base + path);
      await loadedMain(page);
      const strip = page.getByRole('navigation', { name: tr.eventsManage.nav.label, exact: true });
      const box = (await strip.boundingBox())!;
      seen.push([box.x, box.y, box.width, box.height].map(Math.round));
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    }
    expect(new Set(seen.map(String)).size, JSON.stringify(seen)).toBe(1);
  });
});

test.describe('açılamayan sayfalar aynı çerçevede', () => {
  const F = tr.org.forbidden;

  async function openState(page: Page, path: string, name: string, title: string) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const main = await loadedMain(page);
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(main.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
    return main;
  }

  test('iki adımlı doğrulama kurulu değil: neden + kurulum; kod sorulmaz', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(MFA_SETUP_SESSION_VALUE));
    for (const [name, path] of [
      [org.events, `${company}/etkinlikler`],
      [org.settings, `${company}/uyeler`],
      [org.members, `${club}/uyeler`],
      [org.settings, `${university}/uyeler`],
      [admin.moderation, '/admin/moderasyon/sikayetler'],
    ] as const) {
      const main = await openState(page, path, name, F.mfaTitle);
      await expect(main.getByText(F.mfaSetupBody, { exact: true })).toBeVisible();
      await expect(main.getByText(F.title, { exact: true })).toHaveCount(0);
      await expect(main.getByRole('link', { name: F.mfaSetup, exact: true })).toHaveAttribute(
        'href',
        /\/ayarlar\/guvenlik$/,
      );
      await expect(main.getByRole('button', { name: F.stepUp, exact: true })).toHaveCount(0);
      const strip = main.getByRole('navigation', { name, exact: true });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await frame(main, strip, `${path} (${width} px)`);
      }
    }
  });

  test('ana sayfalarda sayılar sessizce kaybolmaz: aynı uyarı (WEB-207)', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(MFA_SETUP_SESSION_VALUE));
    for (const path of [university, company, '/admin']) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      const main = await loadedMain(page);
      await expect(main.getByRole('heading', { name: F.mfaTitle, exact: true })).toBeVisible();
      await expect(main.getByText(F.mfaSetupBody, { exact: true })).toBeVisible();
      await expect(main.getByRole('link', { name: F.mfaSetup, exact: true })).toHaveAttribute(
        'href',
        /\/ayarlar\/guvenlik$/,
      );
      await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1);
    }
  });

  test('toplama ekranları: özet şeridi yerine sayfanın doğrulama uyarısı (WEB-210)', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(MFA_VERIFY_SESSION_VALUE));
    for (const path of [
      'kaynaklar',
      'cekimler',
      'etkinlikler',
      'kulupler',
      'eslemeler',
      'cikislar',
    ]) {
      await page.goto(`/admin/toplama/${path}`);
      const main = await loadedMain(page);
      await expect(main.getByRole('heading', { name: F.mfaTitle, exact: true }), path).toHaveCount(
        1,
      );
      await expect(main.getByRole('button', { name: F.stepUp, exact: true }), path).toBeVisible();
    }
  });

  test('platform rolü yok: arama ve oluşturma sayfaları boş form değil, erişim ekranı (WEB-207)', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders({ cookie: PLAIN_SESSION });
    for (const path of [
      '/admin/kullanicilar',
      '/admin/denetim',
      '/admin/eposta-bastirma',
      '/admin/kulupler/yeni',
      '/admin/kvkk/basvurular/yeni',
      '/admin/kvkk/ihlaller/yeni',
      '/admin/finans/yasal-taraflar/yeni',
      '/admin/katalog/hizmetler',
      '/admin/kvkk/metinler',
    ]) {
      await page.goto(path);
      const main = await loadedMain(page);
      const title = main.getByRole('heading', { name: tr.admin.forbidden.title, exact: true });
      await expect(title, path).toBeVisible();
      await expect(main.getByText(tr.admin.forbidden.noRole, { exact: true })).toBeVisible();
      await expect(main.locator('form, input'), path).toHaveCount(0);
    }
  });

  test('kurulu ama bu oturum doğrulanmamış: kod penceresi açılır, doğrulayınca sayfa gelir', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(MFA_VERIFY_SESSION_VALUE));
    const main = await openState(page, `${company}/uyeler`, org.settings, F.mfaTitle);
    await expect(main.getByText(F.mfaVerifyBody, { exact: true })).toBeVisible();
    const before = await main.getByRole('heading', { level: 1 }).boundingBox();
    await main.getByRole('button', { name: F.stepUp, exact: true }).click();
    const S = tr.security.stepUp;
    const dialog = page.getByRole('dialog', { name: S.title, exact: true });
    await expect(dialog).toBeVisible();
    // Pencere sayfanın üstünde açılır, başlığı ve sekmeleri aşağı itmez.
    expect(await page.locator('main#main h1').boundingBox()).toEqual(before);
    // Taklit durumsuz: doğrulanmış oturumu yeni çerez değeri temsil eder.
    await context.setExtraHTTPHeaders({ cookie: SESSION });
    await dialog.getByLabel(S.code).fill('123456');
    await dialog.getByRole('button', { name: S.submit, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('main#main table')).toBeVisible();
    await expect(page.locator('main#main h1')).toHaveText(org.settings);
  });

  test('yönetim genel bakışı: kod girilince uyarının yerine bekleyen işler gelir (WEB-209)', async ({
    page,
    context,
  }) => {
    await context.setExtraHTTPHeaders(session(MFA_VERIFY_SESSION_VALUE));
    await page.goto('/admin');
    const main = await loadedMain(page);
    const title = main.getByRole('heading', { level: 2, name: F.mfaTitle, exact: true });
    const pending = main.getByRole('region', { name: tr.admin.home.pending.title, exact: true });
    await expect(title).toHaveCount(1);
    await expect(main.getByText(F.mfaVerifyBody, { exact: true })).toBeVisible();
    await expect(pending).toHaveCount(0);
    await main.getByRole('button', { name: F.stepUp, exact: true }).click();
    const S = tr.security.stepUp;
    const dialog = page.getByRole('dialog', { name: S.title, exact: true });
    await context.setExtraHTTPHeaders({ cookie: SESSION });
    await dialog.getByLabel(S.code).fill('123456');
    await dialog.getByRole('button', { name: S.submit, exact: true }).click();
    await expect(pending).toBeVisible();
    await expect(title).toHaveCount(0);
  });
});

test('şikâyet kuyruğu: 200 karakterlik bölünmez başlık satırı taşırmaz, olağan ad kelimeden bölünmez (WEB-209)', async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({ cookie: SESSION });
  for (const width of [360, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/admin/moderasyon/sikayetler');
    const main = await loadedMain(page);
    const rows = main.locator('[data-slot="card-list-item"]');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText(REPORT_QUEUE_NAMES.unbroken);
    const name = main.getByRole('link', { name: REPORT_QUEUE_NAMES.org }).locator('span');
    const measured = await name.evaluate((el) => {
      const node = el.firstChild!;
      const range = document.createRange();
      const split = [...node.textContent!.matchAll(/\S+/g)].filter(({ 0: word, index }) => {
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        return range.getClientRects().length > 1;
      });
      const card = el.closest('ul')!;
      return {
        split: split.map(([word]) => word),
        overflow:
          card.scrollWidth > card.clientWidth ||
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(measured, `${width} px`).toEqual({ split: [], overflow: false });
  }
});

test.describe('bulunamayan kayıt', () => {
  test.use({ signedIn: true });

  test('panelin menüsü ve ana sayfa bağlantısı yerinde', async ({ page }) => {
    for (const [path, home] of [
      [`${club}/satislar/bozuk-kimlik`, club],
      [`${company}/faturalar/bozuk-kimlik`, company],
      [`${university}/satislar/bozuk-kimlik`, university],
      ['/admin/finans/siparisler/bozuk-kimlik', '/admin'],
    ] as const) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      const main = await loadedMain(page);
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(
        tr.errorPages.notFound.title,
      );
      await expect(page.getByRole('navigation', { name: tr.panel.nav, exact: true })).toBeVisible();
      await expect(main.getByRole('link', { name: tr.errorPages.home })).toHaveAttribute(
        'href',
        new RegExp(`${home}$`),
      );
    }
  });
});
