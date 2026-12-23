import AxeBuilder from '@axe-core/playwright';
import type { APIRequestContext, Locator, Page, Route } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  BIRTH_DATE_SESSION_VALUE,
  CLUB_ID,
  REGISTRATION_NOTICES,
  SIGNUP_DETAILS_SESSION_VALUE,
  TERMS_SESSION_VALUE,
} from './fixtures';
import { expect, test } from './test';

/**
 * Kapı ekranları (koşul kabulü, doğum tarihi, kayıt bilgileri; koşul kapısında açık kalan telefon bölümü) sayfayla
 * değil, çizilince iner (WEB-214). İnemezse kapı açılmış sayılmaz: hata ve "Tekrar dene" görünür, arkadaki sayfa
 * çizilmez, hesap menüsünden çıkış yapılabilir. Arkadaki sayfanın kendi betiği inmezse de kapı ve menü çalışır (WEB-227).
 */
test.use({ signedIn: true });

// Test bitince süren `stopChunk` okumasının yanıtı sayfayla kapanır; o hata bu testi ya da sıradakini düşürmesin
// (WEB-222). Test sürerken oluşan hata yine düşürür. Ortak fikstürde değil: orada `route.fallback()` ile API
// taklidine inmiş istekler de bırakılır ve taklidin yanıtı "Route is already handled" verir.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

const CHUNKS = '**/_next/static/chunks/**';
const main = (page: Page) => page.locator('main#main');
const accountMenu = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: tr.site.account.menu, exact: true });

type Gate = {
  name: string;
  session: string;
  /** Yalnız kapı formunun parçasında geçen metin. */
  marker: string;
  /** Kapının örttüğü sayfa ve onun başlığı. */
  path: string;
  behind: string;
  title: string;
  /** Kapıdan muaf sayfa ve oradan kapıya götüren bağlantı. */
  exempt: { path: string; link: string; to: string };
  form: (page: Page) => Locator;
};

const GATES: Gate[] = [
  {
    name: 'koşul kabulü',
    session: TERMS_SESSION_VALUE,
    marker: 'exemptSectionIntro',
    path: '/panel',
    behind: tr.profile.dashboard.accountTitle,
    title: tr.terms.gate.title,
    exempt: {
      path: '/mesajlar',
      link: tr.terms.gate.exemptAccept,
      to: '/ayarlar/kullanim-kosullari',
    },
    form: (page) => main(page).getByRole('button', { name: tr.terms.gate.submit, exact: true }),
  },
  {
    name: 'doğum tarihi',
    session: BIRTH_DATE_SESSION_VALUE,
    marker: 'birthDate.prompt',
    path: '/panel',
    behind: tr.profile.dashboard.accountTitle,
    title: tr.birthDate.prompt.title,
    exempt: { path: '/ayarlar/kvkk', link: tr.birthDate.exempt.link, to: '/panel' },
    form: (page) => main(page).getByLabel(tr.birthDate.field, { exact: true }),
  },
  {
    name: 'kayıt bilgileri',
    session: SIGNUP_DETAILS_SESSION_VALUE,
    marker: 'signupDetails.prompt',
    path: '/panel',
    behind: tr.profile.dashboard.accountTitle,
    title: tr.signupDetails.prompt.title,
    exempt: { path: '/ayarlar/kvkk', link: tr.signupDetails.exempt.link, to: '/panel' },
    form: (page) =>
      main(page).getByRole('button', { name: tr.signupDetails.prompt.submit, exact: true }),
  },
];

/**
 * Yalnız `marker` geçen (`except` geçmeyen) betik parçalarını durdurur; ötekiler olağan iner. `resume` sonraki
 * istekleri serbest bırakır. Yakalayıcı `page.unroute` ile kaldırılmaz: kaldırılırsa süren okuması test bitince
 * susturulamaz (WEB-222).
 */
async function stopChunk(
  page: Page,
  marker: string,
  stop: (route: Route) => Promise<void>,
  except?: string,
) {
  const stopped: string[] = [];
  let stopping = true;
  await page.route(CHUNKS, async (route) => {
    if (!stopping) return route.fallback();
    const response = await route.fetch();
    const code = await response.text();
    if (!code.includes(marker) || (except && code.includes(except))) {
      return route.fulfill({ response });
    }
    stopped.push(new URL(route.request().url()).pathname);
    return stop(route);
  });
  const resume = () => {
    stopping = false;
  };
  return { stopped, resume };
}

async function signIn(page: Page, value: string) {
  await page.context().setExtraHTTPHeaders({ cookie: `__Host-koro_session=${value}` });
  await page.route('**/api/v1/notices/*', (route) =>
    route.fulfill({ json: REGISTRATION_NOTICES[1] }),
  );
}

const retry = (scope: Locator) =>
  scope.getByRole('button', { name: tr.appShell.actions.retry, exact: true });

test.describe('JS kapalı', () => {
  test.use({ javaScriptEnabled: false });
  for (const { name, session, path, behind, title } of GATES) {
    test(`${name}: ekranın HTML'i sunucudan gelir, arkadaki sayfa çizilmez`, async ({ page }) => {
      await signIn(page, session);
      await page.goto(path);
      await expect(main(page)).toHaveCount(1);
      await expect(
        main(page).getByRole('heading', { level: 1, name: title, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('heading', { name: behind, exact: true })).toHaveCount(0);
    });
  }
});

for (const { name, session, marker, path, behind, title, exempt, form } of GATES) {
  test(`${name}: form inemezse sayfa örtülü kalır, "Tekrar dene" getirir, çıkış yapılabilir`, async ({
    page,
  }) => {
    await signIn(page, session);
    const { stopped, resume } = await stopChunk(page, marker, (route) => route.abort());
    await page.goto(path);
    const covered = async () => {
      await expect(main(page)).toHaveCount(1);
      await expect(main(page).getByRole('alert')).toContainText(tr.errors.network);
      await expect(page.getByRole('heading', { name: behind, exact: true })).toHaveCount(0);
      await expect(form(page)).toHaveCount(0);
    };
    await covered();
    expect(stopped.length, 'form ayrı parçada').toBeGreaterThan(0);

    // Yine inemez: kapı kapalı kalır.
    const before = stopped.length;
    await retry(main(page)).press('Enter');
    await expect.poll(() => stopped.length).toBeGreaterThan(before);
    await covered();

    // Çıkış kapının dışındadır.
    let logouts = 0;
    await page.route('**/api/v1/auth/sessions/current', (route) => {
      logouts += 1;
      return route.fulfill({ status: 204 });
    });
    await accountMenu(page).press('Enter');
    await expect(
      page.getByRole('menuitem', { name: tr.auth.session.logout, exact: true }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    resume();
    await retry(main(page)).press('Enter');
    await expect(form(page)).toBeVisible();
    await expect(main(page).getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: behind, exact: true })).toHaveCount(0);

    await accountMenu(page).press('Enter');
    await page.getByRole('menuitem', { name: tr.auth.session.logout, exact: true }).press('Enter');
    await page.waitForURL('**/giris');
    expect(logouts).toBe(1);
  });

  test(`${name}: muaf sayfadan gelince form inemezse sayfa örtülü kalır`, async ({ page }) => {
    await signIn(page, session);
    await page.goto(exempt.path);
    await expect(page.getByRole('note').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    const { resume } = await stopChunk(page, marker, (route) => route.abort());
    await page.getByRole('note').getByRole('link', { name: exempt.link, exact: true }).click();
    await page.waitForURL(`**${exempt.to}`);
    await expect(main(page).getByRole('alert')).toContainText(tr.errors.network);
    await expect(page.getByRole('heading', { name: behind, exact: true })).toHaveCount(0);
    resume();
    await retry(main(page)).press('Enter');
    await expect(form(page)).toBeVisible();
  });

  // Form inene dek hidrasyon bekler (form kabukla inerken de öyleydi): ekran görünür ama gönderilemez.
  test(`${name}: form inerken sayfa örtülü ve form gönderilemez, inince form ve hesap menüsü çalışır`, async ({
    page,
  }) => {
    await signIn(page, session);
    let release = () => {};
    const arrived = new Promise<void>((resolve) => (release = resolve));
    const { stopped } = await stopChunk(page, marker, async (route) => {
      await arrived;
      await route.fallback();
    });
    await page.goto(path, { waitUntil: 'commit' });
    await expect.poll(() => stopped.length).toBeGreaterThan(0);
    await expect(
      main(page).getByRole('heading', { level: 1, name: title, exact: true }),
    ).toBeVisible();
    await expect(main(page)).toHaveCount(1);
    await expect(page.getByRole('heading', { name: behind, exact: true })).toHaveCount(0);
    await expect(main(page).locator('button:enabled')).toHaveCount(0);

    release();
    await expect(main(page).locator('button[type="submit"]')).toBeEnabled();
    await accountMenu(page).press('Enter');
    await expect(
      page.getByRole('menuitem', { name: tr.auth.session.logout, exact: true }),
    ).toBeVisible();
  });
}

test('telefon bölümü inemezse yalnız o bölüm düşer: koşul kabulü çalışır, sayfanın kalanı örtülü', async ({
  page,
}) => {
  await signIn(page, TERMS_SESSION_VALUE);
  // Örtülen güvenlik sayfasının kendi parçası da telefon bölümünü taşır; o iner, yalnız kapınınki durur.
  const { stopped, resume } = await stopChunk(
    page,
    'security.phone',
    (route) => route.abort(),
    'security.sessions',
  );
  await page.goto('/ayarlar/guvenlik');
  await expect(main(page).getByRole('alert')).toContainText(tr.errors.network);
  expect(stopped.length, 'bölüm ayrı parçada').toBeGreaterThan(0);
  await expect(
    main(page).getByRole('button', { name: tr.terms.gate.submit, exact: true }),
  ).toBeEnabled();
  const phone = page.getByRole('heading', { name: tr.security.phone.title, exact: true });
  await expect(phone).toHaveCount(0);
  const rest = page.getByRole('heading', { name: tr.security.sessions.title, exact: true });
  await expect(rest).toHaveCount(0);
  await accountMenu(page).press('Enter');
  await expect(
    page.getByRole('menuitem', { name: tr.auth.session.logout, exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  resume();
  await retry(main(page)).press('Enter');
  await expect(phone).toBeVisible();
  await expect(rest).toHaveCount(0);
});

/**
 * `path`'in kendi betiklerini durdurur: aynı düzende, kendi betiği olmayan `plain` sayfasında geçmeyenler. Örtülü
 * sayfanınkiler belgede yalnız akış verisindedir, `<script>` etiketi yoktur. Belge `page.request` ile okunmaz: yanıtın
 * dil çerezi tarayıcıya yazılır ve elle verilen oturum başlığı düşer.
 */
async function stopOwnChunks(
  { page, request }: { page: Page; request: APIRequestContext },
  { path, plain, session }: { path: string; plain: string; session: string },
) {
  const chunksIn = async (from: string) => {
    const response = await request.get(from, {
      headers: { cookie: `__Host-koro_session=${session}`, 'accept-language': 'tr' },
      maxRedirects: 0,
    });
    expect(response.status(), from).toBe(200);
    const names = (await response.text()).matchAll(/\/_next\/static\/chunks\/[\w.~-]+\.js/g);
    return [...names].map(([name]) => name);
  };
  const layout = new Set(await chunksIn(plain));
  const own = new Set((await chunksIn(path)).filter((name) => !layout.has(name)));
  const stopped: string[] = [];
  await page.route(CHUNKS, (route) => {
    const { pathname } = new URL(route.request().url());
    if (!own.has(pathname)) return route.fallback();
    stopped.push(pathname);
    return route.abort();
  });
  return stopped;
}

async function axeViolations(axe: AxeBuilder): Promise<string[]> {
  const { violations } = await axe
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`);
}

const BEHIND_GATE = GATES.flatMap((gate) => [
  ...['/ayarlar/guvenlik', '/panel'].map((path) => ({
    ...gate,
    path,
    plain: '/etkinliklerim/gorevli',
    menu: accountMenu,
    logout: tr.auth.session.logout,
  })),
  {
    ...gate,
    path: `/kulup/${CLUB_ID}`,
    plain: `/kulup/${CLUB_ID}/duyurular/gonderimler`,
    menu: (page: Page) => page.getByRole('button', { name: 'Deniz Yılmaz' }),
    logout: tr.panel.logout,
  },
]);

for (const { name, session, title, form, path, plain, menu, logout } of BEHIND_GATE) {
  test(`${name}, ${path.replace(CLUB_ID, '<id>')}: sayfanın kendi betiği inmezse kapı, menü ve çıkış klavyeyle çalışır`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, session);
    const stopped = await stopOwnChunks({ page, request }, { path, plain, session });
    await page.goto(path);
    await expect.poll(() => stopped.length, 'sayfanın kendi betiği durdu').toBeGreaterThan(0);

    // Kapı kapalı ve kullanılabilir: arkadaki sayfa çizilmez.
    const covered = async () => {
      await expect(main(page)).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText([title]);
    };
    await covered();
    await expect(form(page)).toBeEnabled();

    let logouts = 0;
    await page.route('**/api/v1/auth/sessions/current', (route) => {
      logouts += 1;
      return route.fulfill({ status: 204 });
    });
    // Kurum seçici dışında bütün sayfa: görünür metni adında geçmiyor (bilinen bulgu, `club-inquiries.spec.ts`).
    const wholePage = new AxeBuilder({ page }).exclude('[data-slot="popover-trigger"].min-h-10');
    expect(await axeViolations(wholePage)).toEqual([]);

    const items = page.getByRole('menuitem');
    const item = page.getByRole('menuitem', { name: logout, exact: true });
    await menu(page).press('Enter');
    await expect(items.first()).toBeFocused();
    // Açılırken yarı saydam olan menünün renkleri animasyon bitince ölçülür.
    await page.getByRole('menu').evaluate(async (element) => {
      const animations = element.getAnimations({ subtree: true });
      await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
    });
    // Yalnız menü: açıkken sayfanın kalanı `aria-hidden`'dır, odak menüde tutulur (Radix).
    expect(await axeViolations(new AxeBuilder({ page }).include('[role="menu"]'))).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(items).toHaveCount(0);
    await expect(menu(page)).toBeFocused();
    await covered();

    // Çıkış menünün son öğesidir. `End` menü odağı alınca basılır, yoksa sayfaya giderdi.
    await page.keyboard.press('Enter');
    await expect(items.first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(item).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/giris');
    expect(logouts).toBe(1);
  });
}
