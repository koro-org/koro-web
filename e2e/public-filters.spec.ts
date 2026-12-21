import tr from '@/messages/tr.json' with { type: 'json' };

import {
  ACTIVE_COMPANY_NAME,
  NEXT_CURSOR,
  NO_RESULT_QUERY,
  PAGED_QUERY,
  SUSPENDED_COMPANY_NAME,
  UNIVERSITY_ID,
} from './fixtures';
import { expect, loadedMain, test } from './test';

const T = tr.public.filters;
/** Etkinlik listesinin arama alanı (S1 `koro-fb`: etiket "Etkinlik ya da kulüp ara", yer tutucu "Etkinlik ara"). */
const SEARCH = tr.events.searchLabel;

/**
 * WEB-069: public etkinlik, kulüp ve şirket listelerinde arama + süzgeç. Durum adreste, form JS'siz çalışır; imleç
 * süzgeçle taşınır, yeni gönderim imleci düşürür; süzgeçli adresin kanoniği süzgeçsiz liste (noindex birim testte:
 * e2e sunucusu `KORO_NOINDEX=true`, metadata JS'siz akışta başa taşınmaz). Erişilebilirlik ve 360 px:
 * `mobile-a11y.spec.ts` "süzgeçli public listeler". Seçiciler `main` içinde: üst çubuktaki site araması (WEB-094) aynı
 * adı ("Etkinlik ya da kulüp ara", "Ara") taşır.
 */
test.describe('JavaScript kapalı', () => {
  test.use({ javaScriptEnabled: false });

  test('etkinlik süzgeci adrese yazılır, değerler formda kalır, temizleme süzgeçsiz listeye döner', async ({
    page,
  }) => {
    await page.goto('/etkinlikler');
    await page.getByRole('main').getByLabel(SEARCH).fill('robotik');
    // "Filtre" penceresi JS ister; JS'siz aynı alanlar ana formdaki "Filtreler" bölmesinde (WEB-109).
    await expect(
      page.getByRole('main').getByRole('button', { name: T.sheet, exact: true }),
    ).toBeHidden();
    await page.getByText(T.more, { exact: true }).click();
    await page.getByLabel(tr.events.category).selectOption('workshop');
    await page.getByLabel(tr.public.city).fill('Ankara');
    // Büyüteç süs (A5): gönderim Enter; iki metin alanlı formda örtük gönderimi görünmez varsayılan düğme taşır.
    await page.getByRole('main').getByLabel(SEARCH).press('Enter');

    await expect(page).toHaveURL(/\/etkinlikler\?/);
    const query = new URL(page.url()).searchParams;
    expect(query.get('ara')).toBe('robotik');
    expect(query.get('kategori')).toBe('workshop');
    expect(query.get('sehir')).toBe('Ankara');
    await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('robotik');
    await expect(page.getByLabel(tr.events.category)).toHaveValue('workshop');
    await expect(page.getByLabel(tr.public.city)).toHaveValue('Ankara');

    await page.getByRole('link', { name: T.clear, exact: true }).click();
    await expect(page).toHaveURL(/\/etkinlikler$/);
    await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('');
  });
});

test('süzgeçli adresin kanoniği süzgeçsiz liste', async ({ page }) => {
  await page.goto('/etkinlikler?ara=robotik&kategori=workshop');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/etkinlikler$/);
});

test('üniversite sayfasının kulüp bağlantısı (WEB-070) süzgeçli liste açar', async ({ page }) => {
  await page.goto(`/kulupler?universite=${UNIVERSITY_ID}`);
  // WEB-172 (v1.2 F1): tek satır; üniversite yerel seçici, "Tüm üniversiteler" seçilince süzgeç kalkar.
  const university = page.getByRole('main').getByRole('combobox', { name: T.university });
  await expect(university).toHaveValue(UNIVERSITY_ID);
  // Burada sınanan hidrasyon sonrası seçim (ana bölüm `loading.tsx` sınırında ayrıca hidratlanır); hidrasyondan önceki
  // seçim aşağıdaki WEB-192 testinde.
  await expect(page.getByRole('main').getByRole('search').locator('[data-hazir]')).toBeAttached();
  await university.selectOption('');
  await page.waitForURL((url) => url.pathname === '/kulupler' && url.search === '');
  await expect(university).toHaveValue('');
});

/**
 * WEB-192: yavaş cihazda hidrasyondan önce yapılan seçim kaybolmaz. CPU CDP ile yavaşlatılır; JS parçaları seçim
 * yapılana dek bekletilir (yarışı belirleyici kılar). Dinleyici bağlanınca seçim bir kez gönderilir; geri dönüşte
 * tarayıcının geri yüklediği eski seçim yeniden gönderilmez, alan adresteki değeri gösterir.
 */
test('yavaş cihazda hidrasyondan önceki seçim gönderilir; geri dönüş yeniden göndermez (WEB-192)', async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Yalnız betik parçaları: CSS de aynı klasörde; bekleyen stil sayfası satır içi akış betiklerini (Suspense) durdurur.
  await page.route('**/_next/static/chunks/**/*.js', async (route) => {
    await gate;
    await route.continue();
  });

  await page.goto(`/kulupler?universite=${UNIVERSITY_ID}`, { waitUntil: 'commit' });
  const university = page.getByRole('main').getByRole('combobox', { name: T.university });
  await expect(university).toHaveValue(UNIVERSITY_ID);
  const ready = page.getByRole('main').getByRole('search').locator('[data-hazir]');
  await expect(ready).not.toBeAttached();
  await university.selectOption('');
  await expect(ready).not.toBeAttached();

  release();
  await page.waitForURL((url) => url.pathname === '/kulupler' && url.search === '');
  await expect(university).toHaveValue('');
  await page.unrouteAll();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/kulupler\\?universite=${UNIVERSITY_ID}$`));
  await expect(ready).toBeAttached();
  // Gönderim dinleyici bağlandığı anda olurdu; kısa süre içinde başka gezinme yok.
  const navigated = await page
    .waitForEvent('framenavigated', { timeout: 1_500 })
    .then(() => true)
    .catch(() => false);
  expect(navigated).toBe(false);
  await expect(page).toHaveURL(new RegExp(`/kulupler\\?universite=${UNIVERSITY_ID}$`));
  await expect(university).toHaveValue(UNIVERSITY_ID);
});

test('"Daha fazla göster" sonraki sayfayı ekler, süzgeci taşır; yeni arama sayfa sayısını düşürür', async ({
  page,
}) => {
  await page.goto(`/kulupler?ara=${PAGED_QUERY}&kategori=technology`);
  await page.getByRole('link', { name: tr.public.showMore, exact: true }).click();
  await expect(page).toHaveURL(/sayfa=2/);
  let query = new URL(page.url()).searchParams;
  expect(query.get('ara')).toBe(PAGED_QUERY);
  expect(query.get('kategori')).toBe('technology');
  await page.getByRole('main').getByRole('searchbox').press('Enter');
  await expect(page).not.toHaveURL(/sayfa=/);
  query = new URL(page.url()).searchParams;
  expect(query.get('ara')).toBe(PAGED_QUERY);
  expect(query.get('kategori')).toBe('technology');
});

test('eski imleç adresi (`?sonraki=`) açılır, devamı imleçle', async ({ page }) => {
  await page.goto(`/kulupler?ara=${PAGED_QUERY}&sonraki=${NEXT_CURSOR}`);
  await expect(page.getByRole('link', { name: tr.public.showMore, exact: true })).toHaveAttribute(
    'href',
    new RegExp(`sonraki=${NEXT_CURSOR}`),
  );
});

const NO_RESULTS = {
  '/etkinlikler': tr.events.agenda.noResults,
  '/kulupler': tr.clubs.noResults,
  '/sirketler': tr.companies.noResults,
};
for (const [path, noResults] of Object.entries(NO_RESULTS)) {
  test(`${path}: boş sonuçta açıklama ve temizleme`, async ({ page }) => {
    await page.goto(`${path}?ara=${NO_RESULT_QUERY}`);
    await expect(page.getByText(noResults, { exact: true })).toBeVisible();
    await page.getByRole('link', { name: T.clear, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByText(noResults, { exact: true })).toHaveCount(0);
  });
}

test('/sirketler: süzgeçli listede askıdaki şirket görünmez (WEB-077)', async ({ page }) => {
  await page.goto('/sirketler?ara=sirket&sehir=Ankara');
  await expect(page.getByRole('link', { name: ACTIVE_COMPANY_NAME, exact: true })).toBeVisible();
  await expect(page.getByText(SUSPENDED_COMPANY_NAME)).toHaveCount(0);
});

test('Go’nun reddedeceği süzgeç değerleri yok sayılır, sayfa 404 olmaz', async ({ page }) => {
  const response = await page.goto(
    '/etkinlikler?ara=a&kategori=gecersiz&baslangic=2026-02-31&universite=kimlik-degil',
  );
  expect(response?.status()).toBe(200);
  await expect((await loadedMain(page)).locator('h1')).toHaveText(tr.events.listTitle);
  await expect(page.getByRole('main').getByLabel(SEARCH)).toHaveValue('');
});
