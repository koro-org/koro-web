import tr from '@/messages/tr.json' with { type: 'json' };

import { UNIVERSITY_ID } from './fixtures';
import { expect, test } from './test';

/**
 * WEB-181: site arama, filtre ve keşif (19 Aralık UX bulguları `mobil-ara`, `mobil-kulup-arama`; R-008 E5–E7). 360 px,
 * oturumsuz (üst çubukta büyüteç). Seçiciler `main` ya da `banner` içinde: üst çubuk ve liste aynı "Ara" adını taşır.
 */
const T = tr.public.filters;
const SEARCH = tr.events.searchLabel;

const opacity = (locator: import('@playwright/test').Locator) =>
  locator.evaluate((node) => getComputedStyle(node).opacity);

test.describe('mobil-ara', () => {
  test('arama alanı olmayan sayfada büyüteç etkinlik listesini açar, arama alanı odaklanır', async ({
    page,
  }) => {
    await page.goto('/kaynaklar');
    await page.getByRole('banner').getByRole('link', { name: tr.site.search.submit }).click();
    await expect(page).toHaveURL(/\/etkinlikler#ara$/);
    await expect(page.getByRole('main').getByLabel(SEARCH)).toBeFocused();
    await page.keyboard.type('robotik');
    await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('robotik');
  });

  test('listede büyüteç sayfadan ayrılmaz, arama alanını odaklar; süzgeçler kalır', async ({
    page,
  }) => {
    await page.goto('/etkinlikler?kategori=workshop');
    const button = page.getByRole('banner').getByRole('link', { name: tr.site.search.submit });
    // Hidrasyondan önceki dokunuş düz bağlantıdır (`#ara` ile liste yeniden açılır, süzgeç düşer); burada sınanan
    // hidrasyon sonrası davranış, dinleyicinin işareti beklenir.
    await expect(button).toHaveAttribute('data-arama-hazir', '');
    await button.click();
    await expect(page.getByRole('main').getByLabel(SEARCH)).toBeFocused();
    expect(new URL(page.url()).search).toBe('?kategori=workshop');
  });

  test('yazınca "Ara" düğmesi görünür; klavye kapandıktan sonra dokunmak Enter ile aynı sonucu verir', async ({
    page,
  }) => {
    await page.goto('/etkinlikler?kategori=workshop');
    const main = page.getByRole('main');
    const box = main.getByLabel(SEARCH);
    const submit = main
      .getByRole('search')
      .first()
      .getByRole('button', { name: T.submit, exact: true });
    expect(await opacity(submit)).toBe('0');
    await box.fill('Sokak');
    await box.blur();
    expect(await opacity(submit)).toBe('1');
    await submit.click();
    await page.waitForURL((url) => url.searchParams.get('ara') === 'Sokak');
    expect(new URL(page.url()).searchParams.get('kategori')).toBe('workshop');
    await expect(main.getByLabel(SEARCH)).toHaveValue('Sokak');
  });
});

test('mobil-kulup-arama: etkinlik aramasından kulüplere metni ve üniversiteyi taşıyarak geçilir', async ({
  page,
}) => {
  await page.goto(`/etkinlikler?ara=M%C3%BCzik&universite=${UNIVERSITY_ID}`);
  const scope = page.getByRole('navigation', { name: tr.public.searchScope.label });
  await scope.getByRole('link', { name: tr.public.searchScope.clubs }).click();
  await page.waitForURL((url) => url.pathname === '/kulupler');
  const query = new URL(page.url()).searchParams;
  expect(query.get('ara')).toBe('Müzik');
  expect(query.get('universite')).toBe(UNIVERSITY_ID);
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveValue('Müzik');
  await expect(page.getByRole('main').getByRole('combobox', { name: T.university })).toHaveValue(
    UNIVERSITY_ID,
  );
  await page
    .getByRole('navigation', { name: tr.public.searchScope.label })
    .getByRole('link', { name: tr.public.searchScope.events })
    .click();
  await page.waitForURL((url) => url.pathname === '/etkinlikler');
  await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('Müzik');
});

test('E7: yazılıp gönderilmeyen sözcük tarih çipine taşınır', async ({ page }) => {
  await page.goto('/etkinlikler');
  await page.getByRole('main').getByLabel(SEARCH).fill('Robotik');
  await page
    .getByRole('group', { name: T.dates.label })
    .getByRole('link', { name: T.dates.tomorrow })
    .click();
  await page.waitForURL((url) => url.searchParams.get('tarih') === 'yarin');
  expect(new URL(page.url()).searchParams.get('ara')).toBe('Robotik');
  await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('Robotik');
});

test('E7: filtre penceresi ana kutudaki taslak sözcüğü alır', async ({ page }) => {
  await page.goto('/etkinlikler?ara=eski');
  await page.getByRole('main').getByLabel(SEARCH).fill('Robotik');
  await page.getByRole('main').getByRole('button', { name: T.sheet, exact: true }).click();
  await page.getByRole('dialog').getByLabel(tr.public.city).fill('Ankara');
  await page.getByRole('dialog').getByRole('button', { name: T.showResults }).click();
  await page.waitForURL((url) => url.searchParams.get('sehir') === 'Ankara');
  expect(new URL(page.url()).searchParams.getAll('ara')).toEqual(['Robotik']);
});

test('E6: pencerede girilen gün hazır günün yerini alır; Tümü ikisini de kaldırır', async ({
  page,
}) => {
  await page.goto('/etkinlikler?tarih=yarin');
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Filtre/ })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(T.fromDate).fill('2026-12-14');
  await dialog.getByLabel(T.toDate).fill('2026-12-20');
  await dialog.getByRole('button', { name: T.showResults }).click();
  await page.waitForURL((url) => url.searchParams.get('baslangic') === '2026-12-14');
  let query = new URL(page.url()).searchParams;
  expect(query.get('bitis')).toBe('2026-12-20');
  expect(query.has('tarih')).toBe(false);
  const dates = page.getByRole('group', { name: T.dates.label });
  await expect(dates.locator('[aria-current]')).toHaveCount(0);

  await page.reload();
  await expect(dates.locator('[aria-current]')).toHaveCount(0);

  await dates.getByRole('link', { name: T.dates.all }).click();
  await page.waitForURL((url) => url.pathname === '/etkinlikler' && url.search === '');
  query = new URL(page.url()).searchParams;
  expect([...query.keys()]).toEqual([]);
});

test('E5: aramada yalnız Koro etkinlikleri; bağlantı aramayı kaldırır, üniversiteyi korur', async ({
  page,
}) => {
  await page.goto(`/etkinlikler?ara=robotik&universite=${UNIVERSITY_ID}`);
  const S = tr.events.agenda.scope;
  await expect(page.getByText(S.koroOnly)).toBeVisible();
  await page.getByRole('link', { name: S.showImported }).click();
  await page.waitForURL((url) => !url.searchParams.has('ara'));
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    universite: UNIVERSITY_ID,
  });
  await expect(page.getByText(S.koroOnly)).toHaveCount(0);
});
