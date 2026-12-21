import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID } from './fixtures';
import { expect, test } from './test';

/**
 * WEB-195 (koro-design E52): seçimi hemen uygulayan süzgeçte "Uygula" yalnız JS kapalıyken çizilir. JS'siz okurda
 * düğme gönderir; JS yavaş yüklenirken yapılan seçim dinleyici bağlanınca gönderilir (WEB-192).
 */
const ROOT = `/sirket/${COMPANY_ID}`;
const RESULTS = `${ROOT}/sonuclar`;
const S = tr.company.insights.sonuclar;
const C = tr.company.calendar.filter;

test.use({ signedIn: true, viewport: { width: 1280, height: 900 } });

/**
 * Panel sayfası `loading.tsx`/`Suspense` ile akar: içerik gizli kapta (`<div hidden id="S:…">`) gelir ve yerine betik
 * koyar; JS'siz okur bu sayfalarda yükleniyor görünümünde kalır (WEB-195'ten önce de böyleydi). Formun kendisini
 * JS'siz sınamak için kaplar burada açılır.
 */
async function revealStreamed(page: Page) {
  await page.evaluate(() => {
    for (const node of document.querySelectorAll('div[hidden][id^="S:"]')) {
      node.removeAttribute('hidden');
    }
  });
}

const FILTERS = [
  { path: RESULTS, form: S.donem, field: S.donem, param: 'donem', value: '90', submit: S.uygula },
  {
    path: `${ROOT}/etkinlikler/takip`,
    form: tr.company.pipeline.filter.label,
    field: tr.company.pipeline.filter.due,
    param: 'adim',
    value: 'bugun',
    submit: tr.company.pipeline.filter.apply,
  },
  {
    path: `${ROOT}/faturalar`,
    form: tr.company.finance.filters.label,
    field: tr.company.finance.filters.direction,
    param: 'yon',
    value: 'received',
    submit: tr.company.finance.filters.apply,
  },
];

for (const { path, form: name, field, param, value, submit } of FILTERS) {
  const label = path.slice(ROOT.length);

  test(`${label}: JS açıkken "Uygula" yok, seçim hemen uygulanır`, async ({ page }) => {
    await page.goto(path);
    const form = page.locator(`form[aria-label="${name}"]`);
    await expect(form.locator('[data-hazir]')).toBeAttached();
    await expect(form.getByRole('button', { name: submit })).toHaveCount(0);
    await form.getByLabel(field, { exact: true }).selectOption(value);
    await page.waitForURL((url) => url.searchParams.get(param) === value);
    await expect(form.getByLabel(field, { exact: true })).toHaveValue(value);
  });

  test.describe('JavaScript kapalı', () => {
    test.use({ javaScriptEnabled: false });

    test(`${label}: "Uygula" görünür ve gönderir`, async ({ page }) => {
      await page.goto(path);
      await revealStreamed(page);
      // Başlık satırı da akar (`PanelBaslik` yedeği formu bir kez daha taşır): kaplar açılınca iki kopya var, biri yeter.
      const form = page.locator(`form[aria-label="${name}"]`).first();
      await form.getByLabel(field, { exact: true }).selectOption(value);
      // Playwright rol seçicisi `<noscript>`'i atlar; JS kapalıyken içerik DOM'dadır ve görünür.
      await form.locator('noscript button[type="submit"]').click();
      await page.waitForURL((url) => url.searchParams.get(param) === value);
      await expect(form.getByLabel(field, { exact: true })).toHaveValue(value);
    });
  });
}

test('Sonuçlar: JS yüklenmeden yapılan seçim kaybolmaz', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/_next/static/chunks/**/*.js', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto(RESULTS, { waitUntil: 'commit' });
  const form = page.locator(`form[aria-label="${S.donem}"]`);
  const period = form.getByLabel(S.donem, { exact: true });
  await period.selectOption('7');
  await expect(form.locator('[data-hazir]')).not.toBeAttached();
  await expect(form.getByRole('button', { name: S.uygula })).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('');

  release();
  await page.waitForURL((url) => url.searchParams.get('donem') === '7');
  await expect(period).toHaveValue('7');
  await page.unrouteAll();
});

test('takvim: "Uygula" yalnız metin yazılınca görünür; düğme ve Enter gönderir', async ({
  page,
}) => {
  await page.goto(`${ROOT}/etkinlikler`);
  const form = page.getByRole('search', { name: C.label });
  await expect(form.locator('[data-hazir]')).toBeAttached();
  const submit = form.getByRole('button', { name: C.apply });
  const width = async () => (await submit.boundingBox())!.width;
  expect(await width()).toBeLessThanOrEqual(1);

  const club = form.getByLabel(C.club, { exact: true });
  await club.fill('Müzik');
  expect(await width()).toBeGreaterThan(40);
  await submit.click();
  await page.waitForURL((url) => url.searchParams.get('kulup') === 'Müzik');

  // Adreste metin süzgeci varken düğme durur: silinen metin de dokunarak uygulanır.
  await expect(form.locator('[data-hazir]')).toBeAttached();
  await club.fill('');
  expect(await width()).toBeGreaterThan(40);
  await submit.click();
  await page.waitForURL((url) => !url.searchParams.has('kulup'));

  await expect(form.locator('[data-hazir]')).toBeAttached();
  expect(await width()).toBeLessThanOrEqual(1);
  await club.fill('Robotik');
  await club.press('Enter');
  await page.waitForURL((url) => url.searchParams.get('kulup') === 'Robotik');
});
