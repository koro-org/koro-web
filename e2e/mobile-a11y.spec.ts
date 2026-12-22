import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  BIRTH_DATE_SESSION_VALUE,
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  COMPANY_SECTORS,
  CONSENT_RENEWAL_NOTICE,
  CONSENT_RENEWAL_NOTICES,
  CONSENT_RENEWAL_SESSION_VALUE,
  CONTACT_REQUEST_ID,
  CONVERSATION_ID,
  CONVERSATION_SUBJECT,
  DPO_SESSION_VALUE,
  FEED_KIND_CURSOR,
  INSTAGRAM_BROKEN_SESSION_VALUE,
  INSTAGRAM_CONNECTED_SESSION_VALUE,
  INSTAGRAM_DELETION_CODE,
  INSTAGRAM_USERNAME,
  INTERESTED_REPORT_ID,
  LOGIN_REFUSED,
  MATCH_SOURCES,
  MESSAGE_REPORT_ID,
  NO_RESULT_QUERY,
  OPPORTUNITY_TITLE,
  ORG_REPORT_ID,
  PENDING_REQUEST_SUBJECT,
  POST_REPORT_ID,
  REGISTRATION_ID,
  RESET_GRANT,
  SIGNUP_DETAILS_SESSION_VALUE,
  TAX_REVIEW_COMPANY_ID,
  TAX_REVIEW_COMPANY_NAME,
  TAX_REVIEW_ETAG,
  UNIVERSITY_ID,
  UNIVERSITY_NO_MATCH,
  UNIVERSITY_RECORD,
} from './fixtures';
import { INQUIRIES_SESSION_VALUE, INQUIRY_REPORT_ID } from './inquiries';
import { EVENT_KEY, fillPattern, listRoutes, routeParam, SIGNED_OUT_GROUPS } from './routes';
import { expect, SESSION, test } from './test';

/**
 * WEB-048c + WEB-059 (Q-41, SR §14/§16-8, BA §6.3, uyum #78): **bütün sayfalar** (`src/app/[locale]` altındaki
 * her `page.tsx`, `routes.ts`) 360×740'ta yatay kaydırmasız ve WCAG 2.2 AA'nın otomatik denetlenebilen kısmında
 * kritik/ciddi/**orta** ihlalsiz; landmark, başlık ve odak sırası kuralları da (axe best-practice'ten seçilmiş) kırar.
 * Her sayfada tek `<main id="main">` ("İçeriğe geç" hedefi) aranır. Ana akışlarda (giriş, etkinlik kaydı, sohbet)
 * klavye testi: sekme sırası + görünür odak. Go yok: API taklidi `mock-api.ts` (sözleşmeden üretilen yanıtlar +
 * `fixtures.ts`).
 */
const WIDTH = 360;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/**
 * WCAG etiketli olmayan ama ticketın istediği yapı kuralları (landmark, sayfa başlığı, odak sırası): axe'ta
 * `best-practice`. `heading-order` bilerek dışarıda (kart başlıklarının düzeyi tasarım paketinde ele alınacak).
 */
const STRUCTURE_RULES = [
  'landmark-banner-is-top-level',
  'landmark-complementary-is-top-level',
  'landmark-contentinfo-is-top-level',
  'landmark-main-is-top-level',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-contentinfo',
  'landmark-no-duplicate-main',
  'landmark-one-main',
  'landmark-unique',
  'region',
  'page-has-heading-one',
  'empty-heading',
  'skip-link',
  'tabindex',
];
/** Testi kıran etki düzeyleri; `minor` yalnız günlükte. */
const BLOCKING = new Set(['critical', 'serious', 'moderate']);

/**
 * `modal`: kipli pencere açık (Radix sayfanın kalanını `aria-hidden` yapar): "İçeriğe geç" DOM'da kalır ama erişilebilirlik
 * ağacında pencerenin arkasındadır.
 * `durum`: beklenen ekran bir durum ekranı (erişim yok; `PanelDurum`).
 */
type AuditOptions = { disableRules?: readonly string[]; modal?: boolean; durum?: boolean };

async function audit(page: Page, path: string, options: AuditOptions = {}) {
  const response = await page.goto(path);
  expect(response?.status(), `${path} durum kodu`).toBeLessThan(400);
  await page.waitForLoadState('networkidle');
  // WEB-122: sunucu bileşeni `<svg>` çizmez (sayfanın Flight verisinde `["$","svg",…]` yok). Çocukları akışta
  // ertelenen sunucu SVG'sini Fizz `style="display:none"` sarmalayıcısıyla gönderir, CSP engeller (kararsız ihlal);
  // çizim istemci modülünde (`src/architecture.test.ts` kaynağı, bu denetim üçüncü taraf paketleri de kapsar).
  const flightSvg = ((await response?.text()) ?? '').split('[\\"$\\",\\"svg\\"').length - 1;
  expect(flightSvg, `${path}: sunucuda çizilen <svg> (Flight verisinde)`).toBe(0);
  // Yönlendirme (ör. oturumsuz → giriş) denetimi boşa düşürmesin: istenen sayfa açık kalmalı.
  expect(new URL(page.url()).pathname, `${path} yönlendirilmemeli`).toBe(path.split('?')[0]);
  const heading = (await page.locator('h1').first().textContent())?.trim();
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.errorPages.notFound.title);
  expect(heading, `${path} hata/404 ekranı açılmamalı`).not.toBe(tr.errorPages.error.title);
  // Panelde durum ekranı başlığı yerinde bırakır (WEB-193): erişim yok / bulunamadı `data-durum` ile ayırt edilir.
  await expect(page.locator('main[data-durum]'), `${path} durum ekranı`).toHaveCount(
    options.durum ? 1 : 0,
  );
  await expectPageChecks(page, path, options);
}

/**
 * Süren belirme animasyonları (`animate-pop-in`: 150 ms saydamlık) bitsin: yarı saydam pencerede axe, dinlenik hâli
 * kuralı geçen düğmeyi düşük kontrastlı ölçer. Sonsuz animasyon (`animate-ses`) beklenmez.
 */
async function settleAnimations(page: Page) {
  await page.evaluate(async () => {
    const ends = (a: Animation) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime));
    const ending = document.getAnimations().filter((a) => a.playState === 'running' && ends(a));
    await Promise.all(ending.map((a) => a.finished.catch(() => undefined)));
  });
}

async function expectPageChecks(page: Page, path: string, options: AuditOptions = {}) {
  await expect(page.locator('main#main'), `${path}: tek <main id="main">`).toHaveCount(1);
  await expect(
    page.getByRole('link', { name: tr.common.skipToContent, includeHidden: options.modal }),
  ).toHaveAttribute('href', '#main');
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `${path}: ${WIDTH} px'de yatay kaydırma`).toBeLessThanOrEqual(WIDTH);
  const rules: Record<string, { enabled: boolean }> = {};
  for (const id of STRUCTURE_RULES) rules[id] = { enabled: true };
  for (const id of options.disableRules ?? []) rules[id] = { enabled: false };
  await settleAnimations(page);
  const { violations, passes } = await new AxeBuilder({ page })
    .options({ runOnly: { type: 'tag', values: AXE_TAGS }, rules })
    .analyze();
  expect(passes.length, `${path}: axe kural değerlendirdi`).toBeGreaterThan(0);
  // Özet CI günlüğüne: küçük ihlaller testi kırmaz ama görünür kalır.
  const count = (impact: string) => violations.filter((v) => v.impact === impact).length;
  console.log(
    `[axe] ${path}: kritik ${count('critical')}, ciddi ${count('serious')}, orta ${count('moderate')}, küçük ${count('minor')}` +
      (violations.length > 0 ? ` (${violations.map((v) => v.id).join(', ')})` : ''),
  );
  const blocking = violations
    .filter((v) => BLOCKING.has(v.impact ?? ''))
    .map((v) => ({
      rule: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    }));
  expect(blocking, `${path}: axe kritik/ciddi/orta ihlal`).toEqual([]);
}

// --- Rota envanteri (WEB-059) ---

/**
 * Dar istisna listesi: taklitle açılamayan ya da düzeltilemeyen ihlali olan sayfa. Her kayıt gerekçeli; `skip`
 * sayfayı tümden atlar, `disableRules` yalnız o kuralları kapatır. Boş kalması hedeftir.
 */
const EXCEPTIONS: Readonly<
  Record<string, { reason: string; skip?: true; disableRules?: readonly string[] }>
> = {
  '/sirket/[org]/duyurular/gonderimler': {
    reason:
      'WEB-166: sayfa kalktı, eski adres imleçsiz Duyurular’a yönlenir (denetlenecek sayfa yok); yönlendirme `dispatch-drawer.spec.ts`’te',
    skip: true,
  },
  '/kulup/[org]/duyurular/gonderimler': {
    reason: 'WEB-196: şirketteki gibi yalnız yönlendirme; `dispatch-drawer.spec.ts`’te',
    skip: true,
  },
};

/** Varsayılan oturumda kapalı olan sayfalar: denetim açık oldukları oturumla (WEB-189; kapalı hâli kendi testinde). */
const ROUTE_SESSIONS: Readonly<Record<string, string>> = {
  // Form yalnız KVKK sorumlusuna açık (WEB-207); öteki rol "erişimin yok" görür.
  '/admin/kvkk/basvurular/yeni': DPO_SESSION_VALUE,
  ...Object.fromEntries(
    [
      '/sirket/[org]/konusmalar/kulupler',
      '/sirket/[org]/konusmalar/kulupler/[talep]',
      '/kulup/[org]/talepler',
      '/kulup/[org]/talepler/[talep]',
      '/kulup/[org]/talepler/engellenenler',
      '/universite/[org]/talepler',
      '/universite/[org]/talepler/[talep]',
      '/universite/[org]/talepler/engellenenler',
    ].map((pattern) => [pattern, INQUIRIES_SESSION_VALUE]),
  ),
};

const ROUTES = listRoutes().map((route) => ({
  ...route,
  path: fillPattern(route.pattern, routeParam),
  exception: EXCEPTIONS[route.pattern],
}));

test('rota envanteri: bütün gruplar, istisnalar güncel', () => {
  expect(ROUTES.length, 'page.tsx envanteri').toBeGreaterThan(200);
  expect(new Set(ROUTES.map((r) => r.group))).toEqual(
    new Set(['public', 'auth', 'email', 'app', 'org', 'admin']),
  );
  const patterns = new Set(ROUTES.map((r) => r.pattern));
  expect(
    [...Object.keys(EXCEPTIONS), ...Object.keys(ROUTE_SESSIONS)].filter((p) => !patterns.has(p)),
    'eskimiş istisna',
  ).toEqual([]);
});

for (const signedIn of [false, true]) {
  test.describe(signedIn ? 'envanter: oturumlu' : 'envanter: oturumsuz', () => {
    // Her sayfa bağımsız: CI'da işçilere ve gerekirse parçalara (shard) dağılsın.
    test.describe.configure({ mode: 'parallel' });
    test.use({ signedIn });
    for (const route of ROUTES.filter((r) => SIGNED_OUT_GROUPS.includes(r.group) !== signedIn)) {
      const { exception } = route;
      test(`${route.pattern} (${route.group})`, async ({ page, context }) => {
        test.skip(Boolean(exception?.skip), exception?.reason);
        const session = ROUTE_SESSIONS[route.pattern];
        if (session) {
          await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${session}` });
        }
        await audit(page, route.path, { disableRules: exception?.disableRules });
      });
    }
  });
}

// --- 404 (WEB-119): envanter dışı kök yakalayıcı (`routes.ts` `NOT_FOUND_CATCH_ALL`) site kabuklu 404'ü çizer ---

for (const signedIn of [false, true]) {
  test.describe(signedIn ? '404: oturumlu' : '404: oturumsuz', () => {
    test.use({ signedIn });
    test('bilinmeyen adres kabuklu 404 ekranını çizer', async ({ page }) => {
      const path = '/bulunmayan-sayfa';
      // Durum kodu (gerçek 404, WEB-185) `http-status.spec.ts`'te; burada kabuklu 404 ekranı denetlenir.
      await page.goto(path);
      await expect(page.locator('h1').first()).toHaveText(tr.errorPages.notFound.title);
      await expectPageChecks(page, `${path} (404)`);
    });
  });
}

// --- Süzgeçli public listeler (WEB-069): açık süzgeç alanları ve boş sonuç, envanterdeki yalın adreslerde görünmez ---

const FILTERED_LISTS = [
  '/etkinlikler?ara=robotik&kategori=workshop&bicim=online&sehir=Ankara&kulup=robotik&baslangic=2026-11-01&bitis=2026-12-01',
  `/etkinlikler?ara=${NO_RESULT_QUERY}`,
  `/kulupler?ara=robotik&kategori=technology&sahiplenme=true&universite=${UNIVERSITY_ID}`,
  `/kulupler?ara=${NO_RESULT_QUERY}`,
  '/sirketler?ara=acme&sehir=Ankara&sektor=energy',
  `/sirketler?ara=${NO_RESULT_QUERY}`,
];

test.describe('süzgeçli public listeler', () => {
  test('şirketlerde sektör seçici telefonda aramanın altında, masaüstünde yanında', async ({
    page,
  }) => {
    await page.goto('/sirketler');
    const search = page.getByRole('searchbox', { name: tr.public.filters.searchCompanies });
    const sector = page.getByRole('combobox', { name: tr.public.filters.sector });
    await expect(sector).toHaveAttribute('aria-expanded', 'false');
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const searchBox = (await search.boundingBox())!;
      const sectorBox = (await sector.boundingBox())!;
      if (width === 360) {
        expect(sectorBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height);
      } else {
        expect(sectorBox.x).toBeGreaterThanOrEqual(searchBox.x + searchBox.width);
        expect(sectorBox.y + sectorBox.height / 2).toBeCloseTo(
          searchBox.y + searchBox.height / 2,
          0,
        );
      }
    }
  });

  for (const path of FILTERED_LISTS) {
    test(path, async ({ page }) => {
      await audit(page, path);
    });
  }
});

// --- Klavye (WEB-059): sekme sırası ve görünür odak ---

type Focused = { name: string; visible: boolean; indicator: boolean };

/** Odaktaki öğe: adı (hata iletisi için), görünür mü, odak göstergesi (çerçeve ya da gölge halkası) var mı. */
function focused(page: Page): Promise<Focused | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || el === document.body) return null;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const label = (el.getAttribute('aria-label') ?? el.textContent ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 40);
    return {
      name: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${label ? ` "${label}"` : ''}`,
      visible: box.width > 0 && box.height > 0,
      indicator:
        (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 1) ||
        style.boxShadow !== 'none',
    };
  });
}

/** Şirketin sektörü aramalı seçiciden (WEB-129): açık hâli de denetlenir, sonra ilk sektör seçilir. */
async function pickSector(page: Page) {
  const field = page.getByRole('main').getByRole('combobox', { name: tr.company.details.sector });
  await field.click();
  await expect(page.getByPlaceholder(tr.ui.comboboxSearch)).toBeFocused();
  await page.getByPlaceholder(tr.ui.comboboxSearch).fill('bilis');
  await page.getByRole('option', { name: COMPANY_SECTORS[0]!.name_tr }).click();
  await expect(field).toHaveText(COMPANY_SECTORS[0]!.name_tr);
}

/** Tab'a basar ve odağın görünür, göstergeli olduğunu denetler; adını döndürür. */
async function tab(page: Page, key = 'Tab'): Promise<string> {
  await page.keyboard.press(key);
  const info = await focused(page);
  expect(info, `${key}: odak sayfada kalmalı`).not.toBeNull();
  expect(info!.visible, `${info!.name}: odaklanan öğe görünür`).toBe(true);
  expect(info!.indicator, `${info!.name}: görünür odak göstergesi (WCAG 2.4.7)`).toBe(true);
  return info!.name;
}

const isFocused = (locator: Locator) => locator.evaluate((el) => el === document.activeElement);

/** Hedefe Tab'la gider (her adımda görünür odak); `within` verilirse yol boyunca odak onun içinde kalır. */
async function tabTo(page: Page, target: Locator, within?: Locator, max = 60): Promise<string[]> {
  const trail: string[] = [];
  for (let i = 0; i < max; i += 1) {
    trail.push(await tab(page));
    if (within) {
      const inside = await within.evaluate((el) => el.contains(document.activeElement));
      expect(inside, `${trail.at(-1)}: odak bölümün içinde kalmalı`).toBe(true);
    }
    if (await isFocused(target)) return trail;
  }
  throw new Error(`${max} Tab'da hedefe ulaşılamadı: ${trail.join(' → ')}`);
}

test.describe('klavye', () => {
  test('giriş: ilk Tab "İçeriğe geç", ardından e-posta → parola → gönder', async ({ page }) => {
    await page.goto('/giris');
    const submit = page.getByRole('button', { name: tr.auth.login.submit, exact: true });
    await expect(submit).toBeEnabled(); // hidrasyon (WEB-051: o zamana dek kapalı)
    await tab(page);
    await expect(page.getByRole('link', { name: tr.common.skipToContent })).toBeFocused();
    // "İçeriğe geç" sıralı gezinmenin başlangıcını `main`'e taşır: sonraki Tab ana içeriğin ilk alanı.
    await page.keyboard.press('Enter');
    await tab(page);
    await expect(page.getByRole('textbox', { name: tr.auth.fields.email })).toBeFocused();
    await tab(page);
    await expect(page.getByLabel(tr.auth.fields.password)).toBeFocused();
    await tabTo(page, submit, page.locator('main#main'));
  });

  test.describe('oturumlu', () => {
    test.use({ signedIn: true });

    test('etkinlik kaydı: düğmeye Tab, Enter kayıt penceresini açar, odak pencerede, alanlar sırayla', async ({
      page,
    }) => {
      await page.goto(`/etkinlikler/${EVENT_KEY}`);
      await page.waitForLoadState('networkidle');
      const start = page.getByRole('button', { name: tr.registration.start, exact: true });
      await tabTo(page, start);
      await page.keyboard.press('Enter');
      // WEB-109: form S1 kayıt penceresinde (`KoroSheet`, Radix): odak pencerenin içine taşınır ve orada kalır.
      const dialog = page.getByRole('dialog', { name: tr.registration.sheetTitle });
      await expect(dialog).toBeVisible();
      const submit = dialog.getByRole('button', { name: tr.registration.submit, exact: true });
      await expect(submit).toBeEnabled();
      await expect(
        dialog.getByRole('textbox', { name: 'Neden katılmak istiyorsun?' }),
      ).toBeVisible();
      const trail = await tabTo(page, submit, dialog);
      // Kapat, metin alanı, tişört bedeni, rıza alanı, Vazgeç, gönder: hiçbiri atlanmaz.
      expect(trail.length, trail.join(' → ')).toBeGreaterThanOrEqual(3);
    });

    test('sohbet: yazma kutusuna Tab, ardından Gönder, Shift+Tab geri', async ({ page }) => {
      await page.goto(`/mesajlar/${CONVERSATION_ID}`);
      const composer = page.getByRole('textbox', { name: tr.conversations.composer.label });
      const send = page.getByRole('button', {
        name: tr.conversations.composer.submit,
        exact: true,
      });
      await expect(send).toBeEnabled();
      await expect(page.locator('[data-site-bottom-bar]')).toHaveCount(0);
      const trail = await tabTo(page, composer);
      expect(trail[0], 'ilk durak "İçeriğe geç"').toContain(tr.common.skipToContent);
      await page.keyboard.type('Merhaba');
      await tab(page);
      await expect(send).toBeFocused();
      await tab(page, 'Shift+Tab');
      await expect(composer).toBeFocused();
      await expect(composer).toHaveValue('Merhaba');
    });
  });

  /**
   * WEB-087: Cache Components istemci geçişinde önceki sayfayı (en çok 3 rota) React Activity ile DOM'da gizli tutar
   * (`display: none`); `main#main` yinelenir. "İçeriğe geç" görünür sayfanın `main`'ine odaklanmalı, ileri ve geri
   * (popstate) geçişte. Kimlikle çözümleme (`label for`, `aria-labelledby`, `#main`) belge sırasındaki ilk öğeye gider:
   * Next etkin dalı önce çizdiği sürece bu da görünür sayfadır; sıra değişirse bu test haber verir.
   */
  test('istemci geçişi: önceki sayfa gizli kalsa da "İçeriğe geç" görünür main’e odaklanır', async ({
    page,
  }) => {
    const mains = page.locator('main#main');
    const visibleMain = mains.filter({ visible: true });
    const skip = page.getByRole('link', { name: tr.common.skipToContent });

    async function expectSkipToVisibleMain(h1: string) {
      await expect(visibleMain, 'tek görünür main').toHaveCount(1);
      await expect(visibleMain.getByRole('heading', { level: 1, name: h1 })).toBeVisible();
      // Yükleniyor hâli (`loading.tsx`, `aria-busy`) da aynı başlığı çizer ama odaklanacak öğesi yok: içerik gelsin.
      await expect(visibleMain, 'sayfa içeriği yüklendi').not.toHaveAttribute('aria-busy', 'true');
      const firstById = await page.evaluate(() => {
        const el = document.getElementById('main');
        return el ? el.checkVisibility() : null;
      });
      expect(firstById, 'belge sırasındaki ilk #main görünür sayfanın').toBe(true);
      await skip.focus();
      await page.keyboard.press('Enter');
      await expect(visibleMain, 'odak görünür main’de').toBeFocused();
      const name = await tab(page);
      const inside = await visibleMain.evaluate((el) => el.contains(document.activeElement));
      expect(inside, `${name}: sonraki Tab görünür sayfanın içinde`).toBe(true);
      await expect(visibleMain, 'geçici tabindex odak çıkınca kalkar').not.toHaveAttribute(
        'tabindex',
      );
    }

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Ana menü dar ekranda da açık (WEB-094: üst çubuğun ikinci satırı; "Menü" düğmesi yok).
    await page
      .getByRole('navigation', { name: tr.site.nav.label })
      .getByRole('link', { name: tr.site.nav.universities })
      .click();
    await expect(page).toHaveURL(/\/universiteler$/);
    await expect(mains, 'önceki sayfanın main’i gizli kopya olarak DOM’da').toHaveCount(2);
    await expectSkipToVisibleMain(tr.universities.listTitle);
    await expect(page, 'atlama adrese #main yazmaz (yönlendiriciye dokunmaz)').toHaveURL(
      /\/universiteler$/,
    );

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(mains).toHaveCount(2);
    await expectSkipToVisibleMain(tr.home.title);
  });
});

// --- Sayfaya özgü akışlar (WEB-048c … WEB-056) ---

test('/ (ana sayfa): arama, sayaç, tarih çipleri, bu hafta, kulüpler (WEB-098, WEB-109, WEB-171)', async ({
  page,
}) => {
  await audit(page, '/');
  await expect(page.getByRole('heading', { level: 1, name: tr.home.title })).toBeVisible();
  await expect(page.locator('[data-slot="vitrin-sayac"]')).toHaveText(
    '21 etkinlik·69 kulüp·5 üniversite',
  );
  // "Önümüzdeki hafta" (v1.2'de kalktı) ve anonimde "Kampüsten duyurular" yok.
  for (const name of ['Önümüzdeki hafta', tr.home.posts.title]) {
    await expect(page.getByRole('heading', { level: 2, name })).toHaveCount(0);
  }
  const search = page.getByRole('search', { name: tr.public.filters.searchEvents });
  await expect(search.getByLabel(tr.events.searchLabel)).toBeVisible();
  for (const name of [tr.home.week.title, tr.home.clubs.title]) {
    await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
  }
  const week = page.getByRole('region', { name: tr.home.week.title });
  await expect(week.getByRole('link', { name: 'Bahar Kariyer Günü' })).toHaveAttribute(
    'href',
    `/etkinlikler/${EVENT_KEY}`,
  );
  await expect(page.getByRole('link', { name: 'Robotik Kulübü' }).first()).toHaveAttribute(
    'href',
    `/kulupler/${CLUB_SLUG}`,
  );
});

test('kulüp bandı açık ve gece temasında beyaz zeminde koyu mor kalır', async ({ page }) => {
  await page.goto(`/kulupler/${CLUB_SLUG}`);
  const band = page.locator('[data-slot="kulup-basligi"] > div:first-child');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(band).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(band.locator('svg path').first()).toHaveCSS('fill', 'rgb(108, 59, 245)');
  }
});

test('üniversite dizini (WEB-070): liste, arama, boş sonuç, fakülte/bölüm/kulüpler', async ({
  page,
}) => {
  const U = tr.universities;
  await audit(page, '/universiteler');
  await expect(page.getByRole('heading', { level: 1, name: U.listTitle })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: tr.site.nav.label })
      .getByRole('link', { name: tr.site.nav.universities }),
  ).toHaveAttribute('aria-current', 'page');
  const detail = `/universiteler/${UNIVERSITY_ID}`;
  // Kartta kısa ad başlık (S1 B8, WEB-112).
  await expect(page.getByRole('link', { name: UNIVERSITY_RECORD.short_name })).toHaveAttribute(
    'href',
    detail,
  );

  // JS'siz çalışan GET süzgeci: arama adrese `ara` olarak düşer, sonuç sunucudan gelir.
  await page.getByRole('searchbox', { name: U.search }).fill(UNIVERSITY_NO_MATCH);
  await page.getByRole('searchbox', { name: U.search }).press('Enter');
  await expect(page).toHaveURL(new RegExp(`\\?ara=${UNIVERSITY_NO_MATCH}$`));
  await expect(page.getByText(U.noResults)).toBeVisible();
  await expect(page.getByRole('searchbox', { name: U.search })).toHaveValue(UNIVERSITY_NO_MATCH);
  // WEB-172 (F1): liste tamamı okunduğunda sonuç sayısı canlı bölgede.
  await expect(
    page.getByRole('search', { name: U.search }).locator('[aria-live="polite"]'),
  ).toHaveText('0 üniversite');
  // Sayfa yeniden açılmadan denetlenir: adresi yukarıdaki `toHaveURL` kesinleştirdi.
  await expectPageChecks(page, `/universiteler?ara=${UNIVERSITY_NO_MATCH}`);

  await audit(page, detail);
  await expect(page.getByRole('heading', { level: 1, name: UNIVERSITY_RECORD.name })).toBeVisible();
  // Kampüs sayfası (WEB-100): fakülteler sayfanın sonunda daraltılmış.
  await page.getByRole('heading', { level: 2, name: U.facultiesTitle }).click();
  const faculty = page.getByRole('region', { name: 'Mühendislik Fakültesi' });
  await expect(faculty.getByRole('heading', { level: 3 })).toBeVisible();
  await expect(faculty.getByText('Bilgisayar Mühendisliği')).toBeVisible();
  const clubs = page.getByRole('region', { name: U.clubsTitle });
  await expect(clubs.getByRole('link', { name: 'Robotik Kulübü' })).toHaveAttribute(
    'href',
    `/kulupler/${CLUB_SLUG}`,
  );
  // Örnek veri kodu (`ORNEK-*`) okura gösterilmez.
  await expect(page.getByText('ORNEK-')).toHaveCount(0);
});

test('hesap ekranları (WEB-164): geniş ekranda yalnız alan sınırı ve klavye odağı', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ['/giris', '/kayit', '/dogrula', '/sifre-sifirla']) {
    await page.goto(path);
    const surface = page.locator('main#main [data-slot="hesap-kart"]');
    await expect(surface).toHaveCSS('box-shadow', 'none');
    await expect(surface).toHaveCSS('border-top-width', '0px');
    if (path === '/giris') {
      const email = page.getByLabel(tr.auth.fields.email, { exact: true });
      await expect(email).toHaveCSS('width', '456px');
      await expect(email).toHaveCSS('border-top-style', 'solid');
      await email.focus();
      await page.keyboard.press('Tab');
      const password = page.getByLabel(tr.auth.fields.password, { exact: true });
      await expect(password).toBeFocused();
      await expect(password).toHaveCSS('outline-width', '3px');
    }
  }
});

test('kayıt (WEB-164): şirket seçimi, ilk hatanın odağı ve tarayıcı geçmişi', async ({ page }) => {
  const { register, personas, fields } = tr.auth;
  await audit(page, '/kayit?next=%2Fsirket%2Fyeni');
  const company = page.getByRole('radio', { name: personas.company });
  const next = page.getByRole('button', { name: register.continue });
  await expect(company).toBeChecked();
  await next.click();
  await expect(page.getByText(register.selected.company)).toBeVisible();
  await next.click();
  const email = page.getByLabel(fields.email, { exact: true });
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(fields.emailRequired);
  await expect(page.getByText(fields.passwordRequired)).toHaveCount(1);
  await expectPageChecks(page, '/kayit (ilk adımda hata)');
  await page.goBack();
  await expect(company).toBeChecked();
  await page.getByRole('radio', { name: personas.club }).check();
  await next.click();
  await expect(page.getByText(register.selected.club)).toBeVisible();
  await page.getByRole('button', { name: register.change }).click();
  await expect(page.getByRole('radio', { name: personas.club })).toBeChecked();
});

test('giriş reddi (WEB-150): her 401 aynı ileti, altında doğrulama ipucu ve yeniden gönderme', async ({
  page,
}) => {
  const L = tr.auth.login;
  const resends: unknown[] = [];
  await page.route('**/api/v1/auth/sessions', (route) => route.fulfill(LOGIN_REFUSED));
  await page.route('**/api/v1/auth/email-verifications/resend', (route) => {
    resends.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/giris');
  const email = 'e2e-ogrenci@example.test';
  await page.getByRole('textbox', { name: tr.auth.fields.email, exact: true }).fill(email);
  await page.getByLabel(tr.auth.fields.password, { exact: true }).fill('e2e-uydurma-deger');
  await page.getByRole('button', { name: L.submit, exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: tr.errors.identity.invalid_credentials }),
  ).toBeVisible();
  await expect(page.getByText(L.unverifiedHint, { exact: true })).toBeVisible();
  await expectPageChecks(page, '/giris (401)');
  await page.getByRole('button', { name: L.resendVerification, exact: true }).click();
  await expect(page.getByText(L.verificationSent, { exact: true }).first()).toBeVisible();
  expect(resends).toEqual([{ email }]);
});

test('SMS ile giriş (WEB-063): yöntem seçimi, maskeli numara, tek kullanımlık kod alanı', async ({
  page,
}) => {
  const A = tr.auth;
  const challenge = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0d';
  const sends: unknown[] = [];
  await page.route('**/api/v1/auth/sessions', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mfa_required: true,
        challenge_id: challenge,
        expires_at: '2026-11-02T10:05:00Z',
        mfa_methods: ['totp', 'sms', 'recovery_code'],
        phone_hint: '***67',
      }),
    }),
  );
  await page.route('**/api/v1/auth/sessions/mfa/sms', (route) => {
    sends.push(route.request().postDataJSON());
    return route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ expires_at: '2026-11-02T10:04:00Z', phone_hint: '***67' }),
    });
  });
  await audit(page, '/giris');
  await page
    .getByRole('textbox', { name: A.fields.email, exact: true })
    .fill('e2e-ogrenci@example.test');
  await page.getByLabel(A.fields.password, { exact: true }).fill('e2e-gizli-parola-WEB063');
  await page.getByRole('button', { name: A.login.submit, exact: true }).click();
  await page.getByRole('button', { name: A.mfa.useSms }).click();
  expect(sends, 'parola adımı SMS göndermez').toEqual([]);
  await page.getByRole('button', { name: A.mfa.smsSend.replace('{phone}', '***67') }).click();
  // Rol + tam ad: bölge/başlık adları alan adını içerebilir (getByLabel alt dizgi eşler).
  const code = page.getByRole('textbox', { name: A.fields.smsCode, exact: true });
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(page.getByRole('status').filter({ hasText: '***67' })).toBeVisible();
  await expectPageChecks(page, '/giris (SMS kodu)');
  expect(sends).toEqual([{ challenge_id: challenge }]);
  expect(page.url()).not.toContain('parola');
});

test('SMS ile parola sıfırlama (WEB-063, WEB-127): kanal seçimi, tek tip metin, kod → yeni parola', async ({
  page,
}) => {
  const R = tr.auth.reset;
  const STEPS = {
    '/api/v1/auth/password-resets': 'request',
    '/api/v1/auth/password-resets/sms/verify': 'verify',
    '/api/v1/auth/password-resets/sms/complete': 'complete',
  } as const;
  const bodies: Record<(typeof STEPS)[keyof typeof STEPS], unknown[]> = {
    request: [],
    verify: [],
    complete: [],
  };
  page.on('request', (request) => {
    const step = STEPS[new URL(request.url()).pathname as keyof typeof STEPS];
    if (request.method() === 'POST' && step) bodies[step].push(request.postDataJSON());
  });
  await audit(page, '/sifre-sifirla');
  await page.getByRole('textbox', { name: R.email, exact: true }).fill('e2e-ogrenci@example.test');
  await expect(page.getByRole('button', { name: R.requestSubmit, exact: true })).toBeVisible();
  await page.getByRole('radio', { name: R.channelSms, exact: true }).check();
  await expect(page.getByText(R.smsHint)).toBeVisible();
  await page.getByRole('button', { name: R.smsSubmit, exact: true }).click();
  await expect(page.getByRole('heading', { name: R.smsTitle })).toBeFocused();
  await expect(page.getByRole('status')).toHaveText(R.smsSentBody);
  const code = page.getByRole('textbox', { name: tr.auth.fields.smsCode, exact: true });
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expectPageChecks(page, '/sifre-sifirla (SMS kodu)');

  // 1. adım yalnız kodu doğrular (BE-240); 2. adım yeni parolayı Go'nun belirteciyle gönderir.
  await code.fill('123456');
  await page.getByRole('button', { name: R.smsVerifySubmit, exact: true }).click();
  await expect(page.getByRole('heading', { name: R.newTitle })).toBeFocused();
  await expectPageChecks(page, '/sifre-sifirla (yeni parola)');
  const password = 'e2e-yepyeni-uzun-parola-WEB127';
  await page.getByLabel(tr.auth.fields.newPassword, { exact: true }).fill(password);
  await page.getByLabel(tr.auth.fields.newPasswordRepeat, { exact: true }).fill(password);
  await page.getByRole('button', { name: R.confirmSubmit, exact: true }).click();
  await expect(page.getByRole('heading', { name: R.doneTitle })).toBeFocused();

  expect(bodies).toEqual({
    request: [{ email: 'e2e-ogrenci@example.test', channel: 'sms' }],
    verify: [{ email: 'e2e-ogrenci@example.test', code: '123456' }],
    complete: [{ reset_token: RESET_GRANT.reset_token, new_password: password }],
  });
  // Belirteç, adres ve kod adreste, çerezde ve tarayıcı deposunda yok.
  const stored = await page.evaluate(() =>
    JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }]),
  );
  for (const secret of [RESET_GRANT.reset_token, 'example', '123456']) {
    expect(page.url()).not.toContain(secret);
    expect(stored).not.toContain(secret);
  }
});

test.describe('oturumlu', () => {
  test.use({ signedIn: true });

  test('etkinlik ayrıntısı + kayıt formu', async ({ page }) => {
    const path = `/etkinlikler/${EVENT_KEY}`;
    await audit(page, path);
    // Taklitte okurun kaydı yok (`fixtures.ts`): düğme ve açılan kayıt formu denetlenir.
    await page.getByRole('button', { name: tr.registration.start, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: tr.registration.sheetTitle });
    await expect(dialog.getByRole('textbox', { name: 'Neden katılmak istiyorsun?' })).toBeVisible();
    await expectPageChecks(page, `${path} (kayıt penceresi açık)`, { modal: true });
  });

  test('tür süzgeçli akış (WEB-084): Fırsatlar sekmesi seçili, kart, sonraki sayfa süzgeci taşır', async ({
    page,
  }) => {
    await audit(page, '/duyurular?tur=firsat');
    const kinds = page.getByRole('navigation', { name: tr.feed.kinds.label });
    await expect(
      kinds.getByRole('link', { name: tr.feed.kinds.opportunities, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: OPPORTUNITY_TITLE })).toBeVisible();
    const next = page.getByRole('link', { name: tr.public.nextPage, exact: true });
    await expect(next).toHaveAttribute('href', `/duyurular?tur=firsat&sonraki=${FEED_KIND_CURSOR}`);
    await kinds.getByRole('link', { name: tr.feed.kinds.all, exact: true }).click();
    await expect(page).toHaveURL(/\/duyurular$/);
  });

  test('"Senin için" fırsat çağrısı (WEB-084): gönderi kartı, gerekçe ve ek rozet', async ({
    page,
  }) => {
    await audit(page, '/panel');
    const calls = page.getByRole('region', { name: tr.recommendations.opportunitiesTitle });
    await expect(calls.getByRole('heading', { level: 4, name: OPPORTUNITY_TITLE })).toBeVisible();
    await expect(calls.getByText(tr.recommendations.reasons.eligibleYear)).toBeVisible();
    await expect(calls.getByText(tr.recommendations.reasons.deadlineSoon)).toBeVisible();
    await expect(calls.getByText(tr.feed.commercial, { exact: true })).toBeVisible();
  });

  test('öğrenci paneli özeti (WEB-072): kayıt, bekleyen talep, gizlilik ve bağlantılar', async ({
    page,
  }) => {
    const S = tr.profile.dashboard.summary;
    await audit(page, '/panel');
    const registrations = page.getByRole('region', { name: S.registrationsTitle });
    await expect(registrations.getByText(tr.myEvents.statuses.confirmed)).toBeVisible();
    await expect(registrations.getByRole('link', { name: S.allRegistrations })).toHaveAttribute(
      'href',
      '/biletler',
    );
    const requests = page.getByRole('region', { name: S.requestsTitle });
    await expect(requests.getByRole('link', { name: PENDING_REQUEST_SUBJECT })).toBeVisible();
    await expect(requests.getByRole('link', { name: S.allRequests })).toHaveAttribute(
      'href',
      '/mesajlar',
    );
    await expect(requests.getByText(CONVERSATION_SUBJECT)).toHaveCount(0);
    const privacy = page.getByRole('region', { name: S.privacyTitle });
    await expect(privacy.getByText(S.on, { exact: true })).toHaveCount(1);
    await expect(privacy.getByText(S.off, { exact: true })).toHaveCount(2);
    await expect(privacy.getByRole('link', { name: S.privacyLink })).toHaveAttribute(
      'href',
      '/ayarlar/gizlilik',
    );
  });

  test('konuşma ekranı (WEB-047): mesajlar düz metin, yön karakteri etkisiz, yazma kutusu', async ({
    page,
  }) => {
    const path = `/mesajlar/${CONVERSATION_ID}`;
    await audit(page, path);
    await expect(page.getByText('Eski kayıt: fatura\ufffdtxt.exe')).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: tr.conversations.composer.label }),
    ).toBeVisible();
    await expect(page.getByRole('note')).toHaveText(tr.conversations.detail.contactNotice);
  });

  test('iletişim talebi (WEB-056, WEB-111): gelen kutusu satırları, kabul edilmiş talep konuşmaya yönlenir', async ({
    page,
  }) => {
    await audit(page, '/mesajlar');
    const main = page.getByRole('main');
    await main.getByRole('tab', { name: tr.messages.inbox.all, exact: true }).click();
    await expect(main.locator(`a[href="/mesajlar/${CONVERSATION_ID}"]`).first()).toBeVisible();
    // Kabul edilmiş ve konuşması olan talep konuşmaya yönlenir (kabul konuşmayı açar).
    await page.goto(`/mesajlar/talepler/${CONTACT_REQUEST_ID}`);
    await expect(page).toHaveURL(new RegExp(`/mesajlar/${CONVERSATION_ID}$`));
  });

  test('konuşmalar (WEB-056): şirket listesinde öğrenci adı ve konu, iki ekranda konu', async ({
    page,
  }) => {
    await audit(page, `/sirket/${COMPANY_ID}/konusmalar`);
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'Deniz Yılmaz' })).toBeVisible();
    await expect(main.getByText(CONVERSATION_SUBJECT)).toBeVisible();
    await audit(page, `/sirket/${COMPANY_ID}/konusmalar/${CONVERSATION_ID}`);
    // WEB-114: bölünmüş görünüm; sayfa başlığı "Mesajlar", konuşmanın başlığı öğrenci adı.
    await expect(page.getByRole('heading', { level: 2, name: 'Deniz Yılmaz' })).toBeVisible();
    // WEB-111: öğrencinin tek gelen kutusu (eski `/mesajlar/konusmalar` 308 ile buraya).
    await audit(page, '/mesajlar');
    await main.getByRole('tab', { name: tr.messages.inbox.all, exact: true }).click();
    await expect(main.getByText(CONVERSATION_SUBJECT).first()).toBeVisible();
  });

  test('mesaj şikâyeti (WEB-056, WEB-145): menüde, yalnız karşı tarafın mesajı seçilebilir, bilgi metniyle', async ({
    page,
  }) => {
    const R = tr.feed.report;
    const D = tr.conversations.detail;
    const path = `/mesajlar/${CONVERSATION_ID}`;
    const reports: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/report')) {
        reports.push(new URL(request.url()).pathname);
      }
    });
    await audit(page, path);
    const messages = page.getByRole('region', { name: D.messagesTitle, exact: true });
    // WEB-145: balonda şikâyet düğmesi yok (koro-design `konusma.html`); şikâyet konuşma menüsünde.
    await expect(messages.getByRole('listitem').getByRole('button')).toHaveCount(0);
    await page.getByRole('button', { name: D.menu }).click();
    await page.getByRole('menuitem', { name: D.report, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: D.report });
    const targets = dialog.getByRole('group', { name: D.reportWhat });
    await expect(targets.getByRole('radio', { name: /ilanınızla ilgileniyorum/ })).toHaveCount(0);
    await targets.getByRole('radio', { name: /Salı 14\.00/ }).check();
    await expect(dialog.getByText(R.anonymityMessage)).toBeVisible();
    await expectPageChecks(page, `${path} (şikâyet penceresi açık)`, { modal: true });
    await dialog.getByLabel(R.reasons.harassment).check();
    await dialog.getByRole('button', { name: R.submit }).click();
    // Bildirim alanındaki görünür toast (Radix ayrıca ekran okuyucu için gizli bir duyuru kopyası çizer).
    const toasts = page.getByRole('region', { name: tr.ui.toastRegion.replace('{hotkey}', 'F8') });
    await expect(toasts.getByText(R.created)).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(reports).toEqual([
      `/api/v1/me/conversations/${CONVERSATION_ID}/messages/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d03/report`,
    ]);
  });

  test('gerçek zamanlı sinyal (WEB-056): aynı origin, belirteçsiz; sinyal konuşmayı REST’ten okutur', async ({
    page,
  }) => {
    const urls: string[] = [];
    await page.routeWebSocket('**/api/v1/me/conversations/live', (ws) => {
      urls.push(ws.url());
      setTimeout(() => {
        ws.send(
          JSON.stringify({
            type: 'message',
            conversation_id: CONVERSATION_ID,
            at: '2026-11-02T10:05:00Z',
          }),
        );
      }, 1_000);
    });
    const refreshed = page.waitForRequest(
      (request) =>
        request.method() === 'GET' &&
        new URL(request.url()).pathname === `/api/v1/me/conversations/${CONVERSATION_ID}`,
    );
    await page.goto(`/mesajlar/${CONVERSATION_ID}`);
    await refreshed;
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]!);
    expect(url.protocol).toBe('ws:');
    expect(url.host).toBe(new URL(page.url()).host);
    expect(url.search).toBe('');
  });

  test('moderasyon (WEB-056): mesaj şikâyetinde mesajlar gerekçeyle bir kez', async ({ page }) => {
    const M = tr.admin.moderation.reportedMessages;
    const path = `/admin/moderasyon/sikayetler/${MESSAGE_REPORT_ID}`;
    const reasons: (string | undefined)[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith(`/reports/${MESSAGE_REPORT_ID}/messages`)) {
        reasons.push(request.headers()['x-koro-access-reason']);
      }
    });
    await audit(page, path);
    const section = page.getByRole('region', { name: M.title });
    await section.getByLabel(tr.admin.breakGlass.reason).fill('Şikâyet incelemesi için gerekli');
    await section.getByRole('button', { name: M.submit }).click();
    await expect(section.getByText(M.reported, { exact: true })).toBeVisible();
    await expect(section.getByRole('button', { name: M.submit })).toHaveCount(0);
    expect(reasons).toEqual([`UTF-8''${encodeURIComponent('Şikâyet incelemesi için gerekli')}`]);
    expect(page.url()).not.toContain('gerekli');
    await expectPageChecks(page, `${path} (mesajlar açık)`);
  });

  test('moderasyon (WEB-203): talep şikâyetinde iki kurum ve taraf, kişi yok', async ({ page }) => {
    const M = tr.admin.moderation.reportedInquiry;
    const path = `/admin/moderasyon/sikayetler/${INQUIRY_REPORT_ID}`;
    await audit(page, path);
    const section = page.getByRole('region', { name: M.title });
    await section.getByLabel(tr.admin.breakGlass.reason).fill('Şikâyet incelemesi için gerekli');
    await section.getByRole('button', { name: M.submit }).click();
    await expect(
      section.getByText(tr.admin.moderation.reportedMessages.reported, { exact: true }),
    ).toBeVisible();
    await expect(section.getByRole('link')).toHaveText(['Deneme Lojistik A.Ş.', 'Robotik Kulübü']);
    expect(page.url()).not.toContain('gerekli');
    await expectPageChecks(page, `${path} (talep açık)`);
  });

  test('moderasyon (WEB-068): kuruluş şikâyetinde kopya, güncel profil, saklanan logo', async ({
    page,
  }) => {
    const O = tr.admin.moderation.report.orgProfile;
    const C = tr.admin.moderation.report.comparison;
    await audit(page, `/admin/moderasyon/sikayetler/${ORG_REPORT_ID}`);
    const snapshot = page.getByRole('region', { name: O.snapshotTitle });
    await expect(snapshot.getByText('Eski Kulüp Adı')).toBeVisible();
    await expect(snapshot.getByText(O.logoGone)).toBeVisible();
    // Şikâyet konusu bağlantılar düz metin: kopyada tek bağlantı bile yok.
    await expect(snapshot.getByText(/sikayet-konusu\.koro\.example/)).toBeVisible();
    await expect(snapshot.getByRole('link')).toHaveCount(0);
    const current = page.getByRole('region', { name: O.currentTitle });
    await expect(current.getByText('Yeni Kulüp Adı')).toBeVisible();
    await expect(current.getByText(C.changed, { exact: true })).toHaveCount(5);
    await expect(current.getByRole('link')).toHaveCount(1);
    await expect(current.getByRole('link', { name: O.openCurrentLogo })).toBeVisible();
    const dropped = page.getByRole('region', { name: O.droppedLogos });
    await expect(dropped.getByRole('link', { name: '1. logoyu yeni sekmede aç' })).toBeVisible();
  });

  test('moderasyon (WEB-076): gönderi şikâyetinde şikâyet anındaki içerik ve güncel içerik', async ({
    page,
  }) => {
    const P = tr.admin.moderation.report.postContent;
    const C = tr.admin.moderation.report.comparison;
    await audit(page, `/admin/moderasyon/sikayetler/${POST_REPORT_ID}`);
    const snapshot = page.getByRole('region', { name: P.snapshotTitle });
    await expect(snapshot.getByText('Şikâyet edilen staj ilanı')).toBeVisible();
    await expect(snapshot.getByText(/sikayet-konusu\.koro\.example/)).toBeVisible();
    await expect(snapshot.getByRole('link')).toHaveCount(0);
    const current = page.getByRole('region', { name: P.currentTitle });
    await expect(current.getByText('Düzenlenmiş staj ilanı')).toBeVisible();
    await expect(current.getByText(P.editedAfterReport)).toBeVisible();
    await expect(current.getByText(C.changed, { exact: true })).toHaveCount(3);
    await expect(current.getByRole('link')).toHaveCount(0);
  });

  test('panel istatistikleri (WEB-049, WEB-085): kutucuklar, tahminler, aralık seçici, süzgeçler, sponsorluk', async ({
    page,
    request,
  }) => {
    const S = tr.stats;
    const H = tr.admin.home;
    await audit(page, '/admin');
    // Dönem seçici yalnız dönem ölçümlerinin yanında, güncel ölçümler ayrı.
    const kpis = page.getByRole('region', { name: H.kpis.title });
    await expect(kpis.getByText(H.kpis.names.engaged_verified_students)).toBeVisible();
    await expect(kpis.locator('dt')).toHaveCount(4);
    await expect(
      kpis.getByRole('group', { name: H.kpis.current }).getByText(H.kpis.names.verified_clubs),
    ).toBeVisible();
    await kpis
      .getByRole('group', { name: H.kpis.period })
      .getByRole('button', { name: new RegExp(`^${H.range.label.split(':')[0]}`) })
      .click();
    await page.getByRole('menuitem', { name: H.range.preset.replace('{days}', '7') }).click();
    await page.waitForURL(/baslangic=\d{4}-\d{2}-\d{2}/);
    // Üstteki sayı seçilen döneme geçer, grafik son 30 günde kalır (WEB-198).
    const engaged = H.kpis.names.engaged_verified_students;
    await expect(
      kpis.locator('dt', { hasText: engaged }).locator('xpath=following-sibling::dd[1]'),
    ).toHaveText('96');
    await expect(page.getByText(H.charts.period)).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: H.charts.students.title })
        .getByRole('listitem')
        .filter({ hasText: H.charts.students.rows.engaged }),
    ).toContainText('412');
    await expectPageChecks(page, '/admin (dönem seçili)');

    // WEB-197: kulüp ana sayfası özet; eski dönem bağlantısı Sonuçlar'a gider.
    const K = tr.club.home;
    await audit(page, `/kulup/${CLUB_ID}`);
    const strip = page.getByRole('region', { name: K.sayilar.baslik, exact: true });
    await expect(strip.locator('dt')).toHaveCount(4);
    await expect(strip.getByText('88 kayıttan 57 kişi geldi', { exact: true })).toBeVisible();
    const attendance = page.getByRole('region', { name: K.katilim.baslik, exact: true });
    await expect(
      attendance.getByRole('img', {
        name: 'Yapay Zekâ Söyleşisi: 80 kayıttan 52 kişi geldi, %65',
        exact: true,
      }),
    ).toBeVisible();
    await expect(attendance.getByRole('listitem').filter({ hasText: 'Film Gecesi' })).toContainText(
      K.katilim.okutulmadi,
    );
    await attendance.getByText(tr.koro.grafik.tabloOlarakGor).click();
    // WEB-202: ikinci grafik sıradaki etkinliğin kayıtları; tablosu klavyeyle açılır. Üyelik Sonuçlar'da.
    const trend = page.getByRole('region', {
      name: 'Kayıtlar: Açık Kaynak Katkı Günü',
      exact: true,
    });
    await expect(
      trend.getByText(
        'Etkinliğe 9 gün var, 42 kayıt oldu. Önceki etkinliğin “Yapay Zekâ Söyleşisi” için 9 gün kala 31 kayıt vardı.',
      ),
    ).toBeVisible();
    await trend.getByText(tr.koro.grafik.tabloOlarakGor).press('Enter');
    await expect(trend.getByRole('rowheader', { name: '9 gün kala (bugün)' })).toBeVisible();
    await expect(page.getByRole('region', { name: K.uyelik.baslik, exact: true })).toHaveCount(0);
    await expectPageChecks(page, 'kulüp ana sayfası (tablolar açık)');
    const clubPending = page.getByRole('button', { name: 'Bekleyenler: 2 iş', exact: true });
    await clubPending.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('link', { name: 'Kararını bekleyen 3 üyelik isteği', exact: true }),
    ).toHaveAttribute('href', `/kulup/${CLUB_ID}/uyeler?durum=pending`);
    await page.keyboard.press('Escape');
    await expect(clubPending).toBeFocused();

    // Sahte oturum çerezi yönlendirmede taşınmaz (`test.ts`): yönlendirme istekle, sayfa ayrıca denetlenir.
    const moved = await request.get(`/kulup/${CLUB_ID}?baslangic=2026-09-01&bitis=2026-10-31`, {
      headers: { cookie: SESSION },
      maxRedirects: 0,
    });
    expect(moved.status()).toBe(308);
    expect(moved.headers().location).toMatch(
      new RegExp(`/kulup/${CLUB_ID}/sonuclar\\?baslangic=2026-09-01&bitis=2026-10-31$`),
    );
    await audit(page, `/kulup/${CLUB_ID}/sonuclar`);
    const members = page.getByRole('region', { name: S.club.members.title });
    await expect(members.getByRole('figure', { name: K.uyelik.grafik })).toBeVisible();
    await members.getByText(tr.koro.grafik.tabloOlarakGor).click();
    await expectPageChecks(page, 'kulüp Sonuçlar (üyelik tablosu açık)');
    await expect(page.getByText(S.club.events.notHeld)).toBeVisible();
    // WEB-085: etkinlik seçimi dönemin etkinliklerinden.
    await expect(page.getByLabel(S.filters.event, { exact: true })).toBeVisible();

    // WEB-168 (v1.2): Ana sayfa dört sayı + bağlam ve iki grafik; dönem ve ayrıntı Sonuçlar sayfasında.
    const I = tr.company.insights;
    await audit(page, `/sirket/${COMPANY_ID}`);
    await expect(page.getByText('20 haktan 15 tanesi kaldı', { exact: true })).toBeVisible();
    const entries = page.getByRole('region', { name: tr.company.home.giris.baslik, exact: true });
    // Giriş 10'un altında: "10’dan az", yüzde ve toplam yok.
    await expect(
      entries.getByRole('img', {
        name: 'Robot Yarışması Hazırlık Atölyesi: kayıt yaklaşık 40, giriş 10’dan az',
        exact: true,
      }),
    ).toBeVisible();
    // WEB-167 (v1.2): bekleyenler üst çubukta; açılır kutu klavyeyle açılır, Esc kapatır.
    const pending = page.getByRole('button', {
      name: 'Bekleyenler: 3 iş, ayrıca satıcının teslimi bekleniyor',
      exact: true,
    });
    await pending.focus();
    await page.keyboard.press('Enter');
    const pendingBox = page.getByRole('dialog', { name: tr.company.pending.title, exact: true });
    await expect(
      pendingBox.getByRole('link', { name: 'Ödeme bekleyen 1 sipariş', exact: true }),
    ).toHaveAttribute('href', `/sirket/${COMPANY_ID}/siparisler?durum=awaiting_payment`);
    await expect(
      pendingBox.getByRole('link', { name: 'Teslimi onaylanacak 3 kalem', exact: true }),
    ).toHaveAttribute('href', `/sirket/${COMPANY_ID}/siparisler?teslim=marked`);
    await expect(
      pendingBox.getByRole('link', { name: /^Teslim bekleyen 1 kalem · son 30 gün/ }),
    ).toHaveAttribute('href', /\/siparisler\?teslim=pending&baslangic=\d{4}-\d{2}-\d{2}&bitis=/);
    // WEB-188: zamanı gelen adımlar satırı, bugünün adımları listesine.
    await expect(
      pendingBox.getByRole('link', { name: 'Zamanı gelen 2 adım', exact: true }),
    ).toHaveAttribute(
      'href',
      `/sirket/${COMPANY_ID}/etkinlikler/takip?gorunum=liste&adim=bugun&sirala=sonraki-adim`,
    );
    await expectPageChecks(page, '/sirket/… (bekleyenler açık)');
    await page.keyboard.press('Escape');
    await expect(pendingBox).toBeHidden();
    await expect(pending).toBeFocused();
    await audit(page, `/sirket/${COMPANY_ID}/sonuclar`);
    // WEB-169 (v1.2): sponsorluk tek tablo; okunamayan etkinlik, eşik altı katılım.
    const sponsorship = page.getByRole('region', { name: I.sonuclar.sponsorluk });
    await expect(
      sponsorship.getByRole('rowheader', { name: /Robot Yarışması Hazırlık Atölyesi/ }),
    ).toBeVisible();
    await expect(
      sponsorship.getByRole('rowheader', { name: new RegExp(I.sponsor.okunamadi) }),
    ).toBeVisible();
    // WEB-086 (BE-199): etkinlik kartından o etkinliğin siparişlerine; süzgeç notu ve kaldırma bağlantısı.
    // Sayfa denetimi tam yüklemeyle: Cache Components istemci geçişinde önceki sayfayı Activity ile gizli tutar
    // (`display: none`, DOM'da), `main#main` sayısı o an 2 olur (Next "preserving-ui-state" rehberi).
    const ordersHref = `/sirket/${COMPANY_ID}/siparisler?etkinlik=${REGISTRATION_ID}`;
    await expect(
      sponsorship.getByRole('link', { name: 'Robot Yarışması Hazırlık Atölyesi: siparişleri gör' }),
    ).toHaveAttribute('href', ordersHref);
    await audit(page, ordersHref);
    // WEB-166 (koro-design v1.2): sekme sayfasında h1 bölümün adı, sekme şeridi başlığın altında (main içinde).
    const N = tr.org.nav;
    const visibleMain = page.locator('main#main').filter({ visible: true });
    await expect(
      visibleMain.getByRole('heading', { level: 1, name: N.items.sponsorship, exact: true }),
    ).toBeVisible();
    await expect(
      visibleMain
        .getByRole('navigation', { name: N.items.sponsorship })
        .getByRole('link', { name: N.tabs.orders, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText(/^Etkinlik( filtresi|: )/)).toBeVisible();
    await expect(
      page.getByRole('link', { name: tr.purchases.orders.eventFilterClearLabel }),
    ).toHaveAttribute('href', `/sirket/${COMPANY_ID}/siparisler`);
    await audit(page, `/sirket/${COMPANY_ID}/sonuclar`);
    // WEB-169: yalnız dönem seçici (demografik filtre arayüzden kalktı); seçim adrese yazılır.
    await expect(page.getByLabel(S.filters.department, { exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: I.sonuclar.donem }).selectOption('7');
    await page.waitForURL(/donem=7/);
    await expect(page.getByRole('region', { name: I.sonuclar.duyuruEtkisi })).toBeVisible();
    await expectPageChecks(page, '/sirket/…/sonuclar (dönem seçili)');

    await audit(page, `/universite/${UNIVERSITY_ID}`);
    await expect(page.getByRole('region', { name: S.university.students.title })).toBeVisible();
    await expect(page.getByText(S.university.students.smallGroups)).toBeVisible();
    await expect(page.getByText(S.university.students.byFaculty)).toBeVisible();
  });

  test('şirket başvurusu (WEB-054): vergi kimliği zorunlu, Go 422 alanda, TCKN yalnız tek başına gider', async ({
    page,
  }) => {
    const C = tr.company;
    const bodies: Record<string, unknown>[] = [];
    // Go'nun BE-165 yanıtı: ilk deneme 422 `orgs.tax_id_required` (alan hataları), ikincisi kayıt.
    await page.route('**/api/v1/companies', async (route) => {
      bodies.push(route.request().postDataJSON() as Record<string, unknown>);
      if (bodies.length === 1) {
        return route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:koro:problem:orgs.tax_id_required',
            title: 'A tax number (VKN) or a TCKN and the tax office are required',
            status: 422,
            code: 'orgs.tax_id_required',
            errors: [
              { location: 'body.tax_no', message: 'required', code: 'orgs.tax_id_required' },
              { location: 'body.tax_office', message: 'required', code: 'orgs.tax_id_required' },
            ],
          }),
        });
      }
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: { ETag: '"c1"' },
        body: JSON.stringify({
          org_id: COMPANY_ID,
          kind: 'company',
          name: 'Örnek Yazılım',
          slug: 'ornek-yazilim',
          status: 'pending_review',
          verified: false,
        }),
      });
    });
    await audit(page, '/sirket/yeni');
    await expect(page.getByText(C.create.reviewNote)).toBeVisible();
    await page.getByLabel(C.create.name).fill('Örnek Yazılım');
    await pickSector(page);
    await page.getByLabel(C.details.size).selectOption('11-50');
    await page.getByLabel(C.taxId.taxNo, { exact: true }).fill('1234567890');
    await page.getByLabel(C.taxId.taxOffice, { exact: true }).fill('Kadıköy');
    await page.getByRole('button', { name: C.create.submit }).click();
    await expect(page.getByLabel(C.taxId.taxNo, { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByLabel(C.taxId.taxOffice, { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByText(tr.errors.orgs.tax_id_required).first()).toBeVisible();
    await expectPageChecks(page, '/sirket/yeni (422 alan hataları)');

    await page.getByLabel(C.taxId.kinds.tckn, { exact: true }).check();
    await expect(page.getByText(C.taxId.tcknPrivacy, { exact: false })).toBeVisible();
    await page.getByLabel(C.taxId.tckn, { exact: true }).fill('10000000146');
    await page.getByRole('button', { name: C.create.submit }).click();
    await expect(page.getByRole('heading', { name: C.create.done.title })).toBeVisible();
    expect(bodies[0]).toMatchObject({ tax_no: '1234567890', tax_office: 'Kadıköy' });
    expect(bodies[1]).toMatchObject({ tckn: '10000000146', tax_office: 'Kadıköy' });
    expect(bodies[1]).not.toHaveProperty('tax_no');
    expect(bodies[1]).not.toHaveProperty('tax_id_kind');
  });

  test('telefon numarası (WEB-063): maskeli numara, SMS adımı, doğrulama kodu ekranı', async ({
    page,
  }) => {
    const P = tr.security.phone;
    const NUMBER = '0532 123 45 45';
    const starts: unknown[] = [];
    await page.route('**/api/v1/me/phone', (route) => {
      starts.push(route.request().postDataJSON());
      return route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ expires_at: '2026-11-02T10:10:00Z', phone_hint: '***45' }),
      });
    });
    await audit(page, '/ayarlar/guvenlik');
    const section = page.getByRole('region', { name: P.title, exact: true });
    await expect(section.getByText('***67', { exact: true })).toBeVisible();
    await expect(
      section.getByRole('region', { name: tr.security.smsMfa.title, exact: true }),
    ).toBeVisible();
    await section.getByRole('button', { name: P.change, exact: true }).click();
    const change = section.getByRole('region', { name: P.change, exact: true });
    await change.getByRole('textbox', { name: P.number, exact: true }).fill(NUMBER);
    // Fikstür hesabında TOTP açık: kanıt uygulamadaki kod.
    await change
      .getByRole('textbox', { name: tr.security.reauth.totpCode, exact: true })
      .fill('123456');
    await change.getByRole('button', { name: P.send, exact: true }).click();
    await expect(section.getByRole('heading', { name: P.codeTitle })).toBeFocused();
    await expect(section.getByRole('textbox', { name: P.code, exact: true })).toHaveAttribute(
      'autocomplete',
      'one-time-code',
    );
    await expectPageChecks(page, '/ayarlar/guvenlik (telefon kodu)');
    expect(starts).toEqual([{ phone: NUMBER, reauth: { totp_code: '123456' } }]);
    expect(await page.content()).not.toContain(NUMBER);
    expect(page.url()).not.toContain('532');
  });

  test('moderasyon (WEB-078): tarafı olunan şikâyette başka moderatör ele almalı denir', async ({
    page,
  }) => {
    const R = tr.admin.moderation.report;
    await audit(page, `/admin/moderasyon/sikayetler/${INTERESTED_REPORT_ID}`, { durum: true });
    await expect(page.getByText(R.interested)).toBeVisible();
    await expect(page.getByRole('link', { name: R.back })).toBeVisible();
  });

  test('yönetim genel bakışı (WEB-102): bekleyen işler, sıfır gizli, ilk iş filtrelenmiş kuyruğa gider', async ({
    page,
  }) => {
    const P = tr.admin.home.pending;
    await audit(page, '/admin');
    const pending = page.getByRole('region', { name: P.title });
    // Fikstür oturumu dpo olmayan platform yöneticisi: Go yalnız ikinci onay bekleyenleri sayar.
    await expect(pending.getByText('1 KVKK talebi ikinci onay bekliyor')).toBeVisible();
    // Sıfır olan kuyruklar (öğrenci belgesi, vergi kimliği) görünmez.
    await expect(pending.getByText(P.open.studentDocuments)).toHaveCount(0);
    await expect(pending.getByText(P.open.taxIdReviews)).toHaveCount(0);
    // + toplanan etkinliklerin onay kuyruğu (BE-231 özeti, WEB-FAZ-A).
    await expect(pending.getByRole('link')).toHaveCount(5);
    const first = pending.getByRole('link').first();
    await expect(first).toContainText('3 kuruluş başvurusu inceleme bekliyor');
    await expect(first).toContainText(P.open.orgReviews);
    await expect(first).toHaveAttribute('href', '/admin/kuruluslar?durum=pending_review');
    await expect(pending.locator('a[href$="/admin/toplama/etkinlikler"]')).toContainText(
      '9 etkinlik onay bekliyor',
    );
    // Uyarılar: yalnız hatalı kaynak (sessiz kaynak yok); kaynak listesine gider.
    const alerts = page.getByRole('region', { name: tr.admin.home.alerts.title });
    await expect(
      alerts.getByText('1 etkinlik kaynağı hata veriyor', { exact: true }),
    ).toBeVisible();
    await expect(alerts.getByRole('link', { name: tr.admin.home.alerts.open })).toHaveAttribute(
      'href',
      /\/admin\/toplama\/kaynaklar$/,
    );
    await expect(page.getByText('Son işlemler')).toHaveCount(0);
    await first.press('Enter');
    await page.waitForURL('**/admin/kuruluslar?durum=pending_review');
  });

  test('yönetim genel bakışı (WEB-198): Öğrenciler ve Kulüpler grafikleri, tablo klavyeyle açılır', async ({
    page,
  }) => {
    const C = tr.admin.home.charts;
    await audit(page, '/admin');
    const students = page.getByRole('region', { name: C.students.title });
    await expect(students.getByRole('listitem')).toHaveText([
      `${C.students.rows.accounts}1.600`,
      `${C.students.rows.verified}1.320`,
      `${C.students.rows.active}860`,
      `${C.students.rows.engaged}412`,
    ]);
    await students.getByText('Tablo olarak gör').press('Enter');
    await expect(students.getByRole('rowheader', { name: C.students.rows.active })).toBeVisible();
    const clubs = page.getByRole('region', { name: C.clubs.title });
    await expect(clubs.getByText('60 kulüpten 41 tanesinin yönetimi onaylı.')).toBeVisible();
    await expect(
      clubs.getByText('Kulüplerin ve üniversitelerin yayında 14 yaklaşan etkinliği var.'),
    ).toBeVisible();
    // WEB-202: etkinlik yapan kulüp, en eski bekleyen ve aktif öğrencinin 12 haftası.
    await expect(clubs.getByRole('listitem').last()).toHaveText(`${C.clubs.rows.held}17`);
    await expect(page.getByText('En eskisi 6 gündür bekliyor')).toBeVisible();
    const weekly = page.getByRole('region', { name: C.weekly.title });
    await expect(
      weekly.getByText('Bu hafta 852 aktif öğrenci var. 9 hafta önce 214 öğrenci vardı.'),
    ).toBeVisible();
    await weekly.getByText('Tablo olarak gör').press('Enter');
    await expect(weekly.getByRole('row', { name: new RegExp(C.weekly.none) })).toHaveCount(1);
    await expectPageChecks(page, '/admin (tablo açık)');
    await clubs.getByRole('link', { name: C.clubs.open }).press('Enter');
    await page.waitForURL('**/admin/kuruluslar?tur=club');
  });

  test('denetim kaydı (WEB-198): sayfa kendiliğinden aramaz, "Son 7 günü göster" arar', async ({
    page,
  }) => {
    const S = tr.admin.audit.search;
    const searches: { occurred_from: string; occurred_to: string }[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/audit-events/search')) searches.push(request.postDataJSON());
    });
    await audit(page, '/admin/denetim');
    const button = page.getByRole('button', { name: S.last7 });
    await expect(button).toBeEnabled();
    expect(searches).toEqual([]);
    await button.press('Enter');
    const results = page.getByRole('region', { name: S.results });
    await expect(results.getByRole('listitem')).toHaveCount(2);
    expect(searches).toHaveLength(1);
    const [{ occurred_from, occurred_to }] = searches as [(typeof searches)[number]];
    expect((Date.parse(occurred_to) - Date.parse(occurred_from)) / 86_400_000).toBe(6);
    await expect(page.getByLabel(S.from, { exact: true }).first()).toHaveValue(occurred_from);
    await expect(button).toBeFocused();
    expect(page.url()).not.toContain('?');
    await expectPageChecks(page, '/admin/denetim (son 7 gün)');
  });

  test('eşleme kuyruğu (WEB-147): kulüp, hesap, karar onaydan sonra gider, sonuç; CSV satır hataları', async ({
    page,
  }) => {
    const M = tr.admin.ingest.matches;
    const I = tr.admin.ingest.import;
    const PATH = '/admin/toplama/eslemeler';
    const [waiting, reading, stopped] = MATCH_SOURCES;
    const patches: unknown[] = [];
    await page.route(`**/api/v1/admin/ingest/sources/${waiting!.id}/settings`, (route) => {
      patches.push(route.request().postDataJSON());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...waiting,
          club_verified: true,
          enabled: true,
          health: 'healthy',
          paused_reason: undefined,
          runs: [],
        }),
      });
    });
    await audit(page, PATH);
    // 360 px'de tablo satırı karttır (`display` değişir, satır rolü düşer): öğe adıyla.
    const row = (label: string) => page.locator('tbody tr').filter({ hasText: label });
    await expect(row(waiting!.label).getByText(M.foundVia.club_site)).toBeVisible();
    await expect(row(waiting!.label).getByText(M.waiting)).toBeVisible();
    await expect(row(reading!.label).getByText(M.reading)).toBeVisible();
    const reject = new RegExp(`^${M.decisions.reject.open}`);
    await expect(row(reading!.label).getByRole('button', { name: reject })).toBeVisible();
    await expect(row(stopped!.label)).toHaveCount(0);

    await row(waiting!.label)
      .getByRole('button', { name: new RegExp(`^${M.decisions.confirm.open}`) })
      .click();
    const dialog = page.getByRole('alertdialog', { name: M.decisions.confirm.title });
    await expect(dialog.getByText(M.effects.starts)).toBeVisible();
    await expectPageChecks(page, `${PATH} (onay penceresi)`, { modal: true });
    expect(patches).toEqual([]);
    await dialog.getByRole('button', { name: M.decisions.confirm.submit, exact: true }).click();
    await expect(page.getByRole('status', { name: M.decisions.confirm.done })).toBeVisible();
    expect(patches).toEqual([{ club_verified: true }]);

    await page.route('**/api/v1/admin/ingest/social-sources/import', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          created: 1,
          existing: 0,
          skipped: 1,
          rows: [
            { index: 0, line: 2, column: 'instagram', status: 'created', club_verified: false },
            {
              index: 1,
              line: 3,
              column: 'instagram',
              handle: 'ornek.kulup',
              status: 'skipped',
              reason: 'club_not_found',
              club_verified: false,
            },
          ],
        }),
      }),
    );

    // Reddedilenler ayrı süzgeçte; orada yalnız onay verilebilir.
    await audit(page, `${PATH}?durum=refused`);
    await expect(row(stopped!.label)).toBeVisible();
    await expect(row(waiting!.label)).toHaveCount(0);
    await expect(row(stopped!.label).getByRole('button', { name: reject })).toHaveCount(0);

    await page.getByRole('button', { name: I.title, exact: true }).click();
    const sheet = page.getByRole('dialog', { name: I.title });
    await sheet.getByLabel(I.university).selectOption({ index: 1 });
    await sheet.getByLabel(I.file).setInputFiles({
      name: 'kulupler.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('kulup_adi,instagram\nÖrnek Kulübü,ornek\nBaşka Kulüp,ornek.kulup\n'),
    });
    await sheet.getByRole('button', { name: I.submit, exact: true }).click();
    await expect(
      sheet.getByText(`Satır 3 · instagram · ornek.kulup: ${I.reasons.club_not_found}`),
    ).toBeVisible();
    await expectPageChecks(page, `${PATH} (CSV sonucu)`, { modal: true });
  });

  test('eşleme kuyruğu 1280 px (WEB-147): karar düğmeleri yan yana, hesap adı bölünmez, taşma yok', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/toplama/eslemeler');
    const { label, handle } = MATCH_SOURCES[0]!;
    const row = page.locator('tbody tr').filter({ hasText: label });
    await expect(row.getByRole('button')).toHaveCount(2);
    const tops = await row
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().top));
    expect(tops[0]).toBe(tops[1]);
    // Ad tek satır kutusunda: ortasından bölünen sözcük iki kutu verirdi.
    const boxes = await row.getByRole('link', { name: label }).evaluate((link, name) => {
      const text = link.firstChild!;
      const start = text.textContent!.indexOf(name);
      const range = document.createRange();
      range.setStart(text, start);
      range.setEnd(text, start + name.length);
      return range.getClientRects().length;
    }, handle);
    expect(boxes).toBe(1);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(1280);
  });

  test('vergi kimliği incelemesi (WEB-091): süzgeçli kuyruk, bekleme zamanı, If-Match’li karar, taraf 403 metni', async ({
    page,
  }) => {
    const O = tr.admin.orgs;
    const R = O.actions.taxIdReview;
    await audit(page, '/admin/kuruluslar?vergi-incelemesi=1');
    // WEB-193: h1 bölümün adı, kuyruk seçili sekmede.
    await expect(
      page.getByRole('heading', { name: tr.admin.nav.items.verification, level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: tr.admin.nav.tabs.taxIdReviews, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    const reviewFilter = page.getByRole('combobox', { name: O.taxIdReviewFilter });
    await expect(reviewFilter).toHaveValue('1');
    await expect(reviewFilter.locator('option:checked')).toHaveText(O.taxIdReviewPending);
    await expect(page.getByText(/vergi kimliği kararı bekliyor/)).toBeVisible();
    await expect(page.getByRole('link', { name: TAX_REVIEW_COMPANY_NAME })).toHaveAttribute(
      'href',
      new RegExp(`/admin/kuruluslar/${TAX_REVIEW_COMPANY_ID}$`),
    );

    const seen: { action: string; ifMatch?: string; body: unknown }[] = [];
    await page.route(
      `**/api/v1/admin/orgs/${TAX_REVIEW_COMPANY_ID}/tax-id-change/*`,
      async (route) => {
        const request = route.request();
        const action = request.url().split('/').pop()!;
        seen.push({ action, ifMatch: request.headers()['if-match'], body: request.postDataJSON() });
        if (action === 'reject') {
          // Go'nun taraf kuralı (BE-208): şirketin üyesi olan platform yöneticisine düz 403.
          return route.fulfill({
            status: 403,
            contentType: 'application/problem+json',
            body: JSON.stringify({
              type: 'urn:koro:problem:forbidden',
              title: 'Forbidden',
              status: 403,
              code: 'forbidden',
            }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { ETag: TAX_REVIEW_ETAG },
          body: JSON.stringify({
            org_id: TAX_REVIEW_COMPANY_ID,
            kind: 'company',
            name: TAX_REVIEW_COMPANY_NAME,
            slug: 'ornek-lojistik',
            status: 'active',
            verified: true,
            created_at: '2026-09-01T09:00:00Z',
          }),
        });
      },
    );
    await audit(page, `/admin/kuruluslar/${TAX_REVIEW_COMPANY_ID}`);
    const review = page.getByRole('region', { name: R.title });
    await review.getByRole('button', { name: R.reject, exact: true }).click();
    await expect(review.getByText(R.rejectWarning)).toBeVisible();
    await review.getByLabel(R.reason, { exact: true }).fill('Vergi levhası eşleşmiyor.');
    await review
      .getByRole('textbox', { name: tr.security.reauth.totpCode, exact: true })
      .fill('123456');
    await review.getByRole('button', { name: R.reject, exact: true }).click();
    await expect(review.getByText(R.party).first()).toBeVisible();
    await expectPageChecks(page, `/admin/kuruluslar/${TAX_REVIEW_COMPANY_ID} (ret, taraf)`);

    await review.getByRole('button', { name: R.approve, exact: true }).click();
    await review.getByRole('button', { name: R.approveSubmit, exact: true }).click();
    await expect(page.getByText(O.actions.done.taxIdApproved)).toBeVisible();
    expect(seen).toEqual([
      {
        action: 'reject',
        ifMatch: TAX_REVIEW_ETAG,
        body: { reason: 'Vergi levhası eşleşmiyor.', reauth: { totp_code: '123456' } },
      },
      { action: 'approve', ifMatch: TAX_REVIEW_ETAG, body: {} },
    ]);
  });

  test('şirket profili (WEB-078): vergi kimliği değişimi kanıt ister, form korunur, aynı ETag', async ({
    page,
  }) => {
    const C = tr.company;
    const seen: { ifMatch?: string; body: Record<string, unknown> }[] = [];
    await page.route(`**/api/v1/orgs/${COMPANY_ID}`, async (route) => {
      const request = route.request();
      if (request.method() !== 'PATCH') return route.fallback();
      const body = request.postDataJSON() as Record<string, unknown>;
      seen.push({ ifMatch: request.headers()['if-match'], body });
      if (!body.reauth) {
        return route.fulfill({
          status: 403,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'urn:koro:problem:identity.reauth_required',
            title: 'Re-authentication required',
            status: 403,
            code: 'identity.reauth_required',
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ETag: '"o2"' },
        body: JSON.stringify({
          org_id: COMPANY_ID,
          kind: 'company',
          name: 'Örnek Yazılım',
          slug: 'ornek-yazilim',
          status: 'active',
          verified: true,
        }),
      });
    });
    await audit(page, `/sirket/${COMPANY_ID}/profil`);
    // Taklidin üretilmiş değerleri kurala uymayabilir: istemci doğrulamasına takılmayan sabit değerler.
    await pickSector(page);
    await page.getByLabel(C.details.size).selectOption('11-50');
    await page.getByLabel(C.details.hqCity).fill('İstanbul');
    await page.getByLabel(C.details.emailDomain).fill('ornek.com.tr');
    await page.getByLabel(C.taxId.kinds.vkn, { exact: true }).check();
    const number = page.getByLabel(C.taxId.taxNo, { exact: true });
    await number.fill('1234567890');
    await page.getByLabel(C.taxId.taxOffice, { exact: true }).fill('Kadıköy');
    await page.getByRole('button', { name: C.settings.profile.submit }).click();
    // Fikstür hesabı TOTP'li platform yöneticisi: kanıt uygulamadaki kod, şirket düşmez.
    const proof = page.getByRole('textbox', { name: tr.security.reauth.totpCode, exact: true });
    await expect(proof).toBeVisible();
    await expect(page.getByText(C.details.taxIdChangeAdmin)).toBeVisible();
    await expect(number).toHaveValue('1234567890');
    await expectPageChecks(page, `/sirket/${COMPANY_ID}/profil (kanıt adımı)`);
    await proof.fill('123456');
    await page.getByRole('button', { name: C.settings.profile.submit }).click();
    await expect(number).toHaveValue('');
    await expect(proof).toHaveCount(0);
    expect(seen).toHaveLength(2);
    expect(seen[1]!.ifMatch).toBe(seen[0]!.ifMatch);
    expect(seen[1]!.body).toMatchObject({
      tax_no: '1234567890',
      reauth: { totp_code: '123456' },
    });
  });

  test('SMS ile parola sıfırlama (WEB-074): rolde neden, kapalı → aç, bekleme tarihi', async ({
    page,
    context,
  }) => {
    const S = tr.security.smsReset;
    const region = () => page.getByRole('region', { name: S.title, exact: true });

    // Fikstür hesabının rolleri var: form yok, yalnız neden.
    await audit(page, '/ayarlar/guvenlik');
    await expect(region().getByText(S.blockedRole, { exact: true })).toBeVisible();
    await expect(region().getByRole('button')).toHaveCount(0);

    await context.setExtraHTTPHeaders({ cookie: '__Host-koro_session=e2e-sms-sifirlama-kapali' });
    const bodies: unknown[] = [];
    await page.route('**/api/v1/me/phone/sms-reset', (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    await audit(page, '/ayarlar/guvenlik');
    await expect(region().getByText(S.statusOff, { exact: true })).toBeVisible();
    await expect(region().getByText(S.risk, { exact: true })).toBeVisible();
    await region()
      .getByLabel(tr.security.reauth.password, { exact: true })
      .fill('uzun-ve-ozel-bir-parola');
    await region().getByRole('button', { name: S.enable, exact: true }).click();
    await expect(
      page.getByText(tr.security.phone.notices.smsResetOn, { exact: true }),
    ).toBeVisible();
    expect(bodies).toEqual([{ reauth: { password: 'uzun-ve-ozel-bir-parola' } }]);

    await context.setExtraHTTPHeaders({ cookie: '__Host-koro_session=e2e-sms-sifirlama-bekliyor' });
    await audit(page, '/ayarlar/guvenlik');
    await expect(region().getByText(/2099/)).toBeVisible();
    await expect(region().getByRole('button', { name: S.disable, exact: true })).toBeVisible();
  });

  test('telefon faktörü (WEB-074): mevcut numaraya kod, sonra kaldır', async ({
    page,
    context,
  }) => {
    const C = tr.security.phoneCode;
    const R = tr.security.phone.remove;
    await context.setExtraHTTPHeaders({ cookie: '__Host-koro_session=e2e-sms-adimi' });
    const sends: unknown[] = [];
    const removes: unknown[] = [];
    await page.route('**/api/v1/me/phone/change-code', (route) => {
      sends.push(route.request().postDataJSON());
      return route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ expires_at: '2026-11-02T10:10:00Z', phone_hint: '***67' }),
      });
    });
    await page.route('**/api/v1/me/phone/remove', (route) => {
      removes.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    await audit(page, '/ayarlar/guvenlik');
    await page.getByRole('button', { name: R.open, exact: true }).click();
    const form = page.getByRole('region', { name: R.title, exact: true });
    await expect(form.getByText(C.noAccess, { exact: true })).toBeVisible();
    await form
      .getByLabel(tr.security.reauth.password, { exact: true })
      .fill('uzun-ve-ozel-bir-parola');
    await form.getByRole('button', { name: C.send, exact: true }).click();
    await expect(form.getByRole('status')).toContainText('***67');
    const code = form.getByRole('textbox', { name: C.code, exact: true });
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await expectPageChecks(page, '/ayarlar/guvenlik (mevcut numaraya kod)');
    await code.fill('123456');
    await form.getByRole('button', { name: R.submit, exact: true }).click();
    await expect(page.getByText(tr.security.phone.notices.removed, { exact: true })).toBeVisible();
    expect(sends).toEqual([{ reauth: { password: 'uzun-ve-ozel-bir-parola' } }]);
    expect(removes).toEqual([
      { reauth: { password: 'uzun-ve-ozel-bir-parola' }, phone_code: '123456' },
    ]);
    expect(page.url()).not.toContain('123456');
  });

  test('doğum tarihi istemi (WEB-088, BE-202): kapatılamaz, KVKK başvuruları açık, tarih bir kez gider', async ({
    page,
    context,
  }) => {
    const B = tr.birthDate;
    const prompt = () => page.getByRole('heading', { level: 1, name: B.prompt.title, exact: true });
    const submit = () => page.getByRole('button', { name: B.prompt.submit, exact: true });
    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${BIRTH_DATE_SESSION_VALUE}`,
    });
    const bodies: unknown[] = [];
    await page.route('**/api/v1/me', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      bodies.push(route.request().postDataJSON());
      // Go tarihi yazdı: sonraki `getMe` istemez (taklit durumsuz; oturum değeri hesabı seçer).
      await context.setExtraHTTPHeaders({ cookie: SESSION });
      return route.fallback();
    });

    await audit(page, '/panel');
    await expect(prompt()).toBeVisible();
    // Kapatma/vazgeç yok: istemdeki tek düğme gönderim.
    await expect(page.locator('main#main').getByRole('button')).toHaveText([B.prompt.submit]);
    for (const path of ['/profil', '/ayarlar/hesap', `/kulup/${CLUB_ID}`]) {
      await page.goto(path);
      await expect(prompt(), path).toBeVisible();
    }
    // KVKK başvuruları ve rızalar (WEB-111'den beri Gizlilik sayfasının "İzinler" bölümü) açık kalır.
    for (const path of ['/ayarlar/kvkk', '/ayarlar/gizlilik']) {
      await audit(page, path);
      await expect(prompt(), path).toHaveCount(0);
      await expect(page.getByRole('note').filter({ hasText: B.exempt.notice }), path).toBeVisible();
    }

    await audit(page, '/panel');
    await submit().click();
    await expect(page.locator('main#main').getByRole('alert')).toBeVisible();
    expect(bodies).toEqual([]);
    await page.getByLabel(B.field, { exact: true }).fill('2004-05-17');
    await submit().click();
    await expect(prompt()).toHaveCount(0);
    await expect(page.locator('main#main h1')).toBeVisible();
    expect(bodies).toEqual([{ birth_date: '2004-05-17' }]);
  });

  test('kayıt bilgilerinin onayı (WEB-150, BE-269): tek ekran, kapatılamaz, KVKK başvuruları açık', async ({
    page,
    context,
  }) => {
    const S = tr.signupDetails;
    const prompt = () => page.getByRole('heading', { level: 1, name: S.prompt.title, exact: true });
    const submit = () => page.getByRole('button', { name: S.prompt.submit, exact: true });
    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${SIGNUP_DETAILS_SESSION_VALUE}`,
    });
    const bodies: unknown[] = [];
    await page.route('**/api/v1/me', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      bodies.push(route.request().postDataJSON());
      await context.setExtraHTTPHeaders({ cookie: SESSION });
      return route.fallback();
    });

    await audit(page, '/ayarlar/kvkk');
    await expect(prompt()).toHaveCount(0);
    await expect(page.getByRole('note').filter({ hasText: S.exempt.notice })).toBeVisible();
    await expect(
      page.getByRole('note').filter({ hasText: tr.birthDate.exempt.notice }),
    ).toHaveCount(0);
    await page.goto(`/kulup/${CLUB_ID}`);
    await expect(prompt()).toBeVisible();

    await audit(page, '/panel');
    await expect(page.locator('main#main').getByRole('button')).toHaveText([S.prompt.submit]);
    await submit().click();
    await expect(page.locator('main#main').getByRole('alert')).toBeVisible();
    await expectPageChecks(page, '/panel (kayıt bilgileri, hata)');
    expect(bodies).toEqual([]);
    await page.getByLabel(tr.birthDate.field, { exact: true }).fill('2004-05-17');
    await submit().click();
    await expect(prompt()).toHaveCount(0);
    await expect(page.locator('main#main h1')).toBeVisible();
    expect(bodies).toEqual([
      {
        first_name: 'Deniz',
        last_name: 'Yılmaz',
        signup_persona: 'student',
        birth_date: '2004-05-17',
        confirm_signup_details: true,
      },
    ]);
  });

  test('yenilenmesi gereken izin (WEB-148): geçerli görünmez, yalnız tıklayınca gösterilen metinle yeniden verilir', async ({
    page,
    context,
  }) => {
    const C = tr.privacy.consents;
    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${CONSENT_RENEWAL_SESSION_VALUE}`,
    });
    await page.route('**/api/v1/notices/current**', (route) =>
      route.fulfill({ json: { items: CONSENT_RENEWAL_NOTICES } }),
    );
    const bodies: unknown[] = [];
    await page.route('**/api/v1/me/consents', async (route) => {
      if (route.request().method() === 'POST') bodies.push(route.request().postDataJSON());
      return route.fallback();
    });
    await audit(page, '/ayarlar/gizlilik');
    const row = page.getByRole('listitem', { name: CONSENT_RENEWAL_NOTICE.title, exact: true });
    await expect(row.getByText(C.renewalRequired, { exact: true })).toBeVisible();
    await expect(row.getByText(C.stateInvalid, { exact: true })).toBeVisible();
    await expect(row.getByText(C.stateOn, { exact: true })).toHaveCount(0);
    await expect(page.getByText(C.renewalRequired, { exact: true })).toHaveCount(1);
    expect(bodies).toEqual([]);
    await row.getByRole('button', { name: C.renew, exact: true }).click();
    await expect
      .poll(() => bodies)
      .toEqual([
        {
          action: 'granted',
          purpose_code: CONSENT_RENEWAL_NOTICE.purpose_code,
          notice_version_id: CONSENT_RENEWAL_NOTICE.notice_version_id,
          text_sha256: CONSENT_RENEWAL_NOTICE.body_sha256,
        },
      ]);
  });

  test('kulübün Instagram bağlantısı (WEB-152): bağlı + kaldırma onayı, kopuk', async ({
    page,
    context,
  }) => {
    const I = tr.instagram;
    const path = `/kulup/${CLUB_ID}/etkinlik-onerileri`;
    const section = page.getByRole('region', { name: I.title, exact: true });
    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${INSTAGRAM_CONNECTED_SESSION_VALUE}`,
    });
    await audit(page, path);
    await expect(section.getByText(`@${INSTAGRAM_USERNAME}`)).toBeVisible();
    await section.getByRole('button', { name: I.disconnect, exact: true }).click();
    await expect(section.getByText(I.disconnectConfirm, { exact: true })).toBeVisible();
    await expectPageChecks(page, `${path} (kaldırma onayı)`);

    await context.setExtraHTTPHeaders({
      cookie: `__Host-koro_session=${INSTAGRAM_BROKEN_SESSION_VALUE}`,
    });
    await audit(page, path);
    await expect(section.getByText(I.ended.expired, { exact: true })).toBeVisible();
    await expect(section.getByRole('button', { name: I.reconnect, exact: true })).toBeVisible();

    // Onay kodu uzun ve bölünmesiz: 360 px'te taşmamalı (kodsuz hâl rota envanterinde).
    await page.goto(`/instagram-veri-silme#code=${INSTAGRAM_DELETION_CODE}`);
    await expect(page.getByText(INSTAGRAM_DELETION_CODE, { exact: true })).toBeVisible();
    await expectPageChecks(page, '/instagram-veri-silme (onay kodu)');
  });

  test('hesap menüsü ve alt çubuk (WEB-094)', async ({ page }) => {
    await audit(page, '/duyurular');
    // Alt çubuk: dört sekme, Keşfet ana sayfaya; menü düğmesi yok.
    const bar = page.getByRole('navigation', { name: tr.site.bottomBar.label });
    for (const name of [
      tr.site.bottomBar.discover,
      tr.site.bottomBar.tickets,
      tr.site.bottomBar.notifications,
      tr.site.bottomBar.profile,
    ]) {
      await expect(bar.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: tr.shell.menu, exact: true })).toHaveCount(0);

    const trigger = page.getByRole('button', { name: tr.site.account.menu, exact: true });
    await trigger.click();
    const menu = page.getByRole('menu');
    for (const name of [
      tr.site.account.profile,
      tr.site.account.clubs,
      tr.site.account.messages,
      tr.site.account.settings,
      tr.auth.session.logout,
    ]) {
      await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
    }
    // Açılırken yarı saydam olan menünün renklerini animasyon bitince ölç (WEB-161 ile aynı yol).
    await menu.evaluate(async (element) => {
      const animations = element.getAnimations({ subtree: true });
      await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
    });
    const { violations } = await new AxeBuilder({ page })
      .include('[role="menu"]')
      .options({ runOnly: { type: 'tag', values: AXE_TAGS } })
      .analyze();
    expect(violations.filter((v) => BLOCKING.has(v.impact ?? ''))).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
