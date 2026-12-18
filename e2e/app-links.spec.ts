import type { APIRequestContext } from '@playwright/test';

import { CLUB_ID, COMPANY_ID, RECORD_ID } from './fixtures';
import { expect, loadedMain, PLAIN_SESSION, SESSION, test } from './test';

/**
 * WEB-061: Go'nun e-posta ve web push bağlantısındaki org yolları (`/orgs/{org_id}/…`; BE-127/BE-144) yolda org türü
 * taşımaz. Proxy onları oturumlu çözücüye (`/bildirim-ac/<yol>`) gönderir; çözücü `getMe.memberships`'in türüyle panel
 * yoluna 307 verir, üyelik yoksa tek tip `/bildirimler`. Taklitteki okur kulüp ve şirket üyesi (`fixtures.ts` `ME`) ve platform yöneticisi (WEB-065: üye olmadığı org'da
 * yönetim karşılığı); rolsüz okur `PLAIN_SESSION` ile.
 *
 * Zincir `request` ile adım adım ve her adımda oturum cookie'siyle izlenir: Chromium `setExtraHTTPHeaders` cookie'sini
 * yönlendirmede göndermez (`test.ts` `SESSION`); son sayfa doğrudan açılır.
 */
const STRANGER_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7cff';

/** Yönlendirme adımları (yol + sorgu), en çok 4; her istek oturum cookie'siyle, yönlendirme izlenmeden. */
async function redirects(request: APIRequestContext, start: string, cookie?: string) {
  const steps: string[] = [];
  let url = start;
  for (let i = 0; i < 4; i++) {
    const response = await request.get(url, {
      maxRedirects: 0,
      headers: cookie ? { cookie } : {},
    });
    if (response.status() !== 307) break;
    const next = new URL(response.headers()['location']!, 'http://koro.invalid');
    url = `${next.pathname}${next.search}`;
    steps.push(url);
  }
  return steps;
}

test.describe('oturumlu', () => {
  test.use({ signedIn: true });

  test('e-postadaki şirket sipariş bağlantısı → çözücü → şirket panelinin sipariş sayfası', async ({
    page,
    request,
  }) => {
    const appPath = `/orgs/${COMPANY_ID}/orders/${RECORD_ID}`;
    const target = `/sirket/${COMPANY_ID}/siparisler/${RECORD_ID}`;
    expect(await redirects(request, appPath, SESSION)).toEqual([`/bildirim-ac${appPath}`, target]);
    await page.goto(target);
    await expect(page).toHaveURL(target);
    await expect((await loadedMain(page)).locator('h1')).toBeVisible();
  });

  test('kuruluş ana sayfası bağlantısı → üyeliğin türündeki panel', async ({ page, request }) => {
    expect(await redirects(request, `/orgs/${CLUB_ID}`, SESSION)).toEqual([
      `/bildirim-ac/orgs/${CLUB_ID}`,
      `/kulup/${CLUB_ID}`,
    ]);
    await page.goto(`/kulup/${CLUB_ID}`);
    await expect((await loadedMain(page)).locator('h1')).toBeVisible();
  });

  test('platform rolü olmayan okur: üye olunmayan kuruluşun bağlantısı → bildirimler (var/yok bilgisi yok)', async ({
    request,
  }) => {
    for (const path of [`/orgs/${STRANGER_ID}/orders/${RECORD_ID}`, `/orgs/${STRANGER_ID}`]) {
      expect(await redirects(request, path, PLAIN_SESSION)).toEqual([
        `/bildirim-ac${path}`,
        '/bildirimler',
      ]);
    }
  });

  // WEB-065: taklitteki okur platform yöneticisi; üye olmadığı kuruluşun türü yönetimin okuduğu `getOrg`'dan
  // (taklitte bilinmeyen kuruluş kulüp) → yönetim karşılığı.
  test('platform yöneticisi: üye olunmayan kuruluşun bağlantısı → yönetim karşılığı', async ({
    request,
  }) => {
    const payout = `/orgs/${STRANGER_ID}/payouts/${RECORD_ID}`;
    expect(await redirects(request, payout, SESSION)).toEqual([
      `/bildirim-ac${payout}`,
      `/admin/finans/hakedisler/${RECORD_ID}`,
    ]);
    // Kulübün alıcı siparişi yok → kuruluşun yönetim sayfası.
    const order = `/orgs/${STRANGER_ID}/orders/${RECORD_ID}`;
    expect(await redirects(request, order, SESSION)).toEqual([
      `/bildirim-ac${order}`,
      `/admin/kuruluslar/${STRANGER_ID}`,
    ]);
  });
});

test('oturumsuz: girişe, dönüş adresi çözücü', async ({ page, request }) => {
  const appPath = `/orgs/${COMPANY_ID}/orders/${RECORD_ID}`;
  const steps = await redirects(request, appPath);
  expect(steps[0]).toBe(`/bildirim-ac${appPath}`);
  expect(new URL(steps[1]!, 'http://koro.invalid').searchParams.get('next')).toBe(
    `/bildirim-ac${appPath}`,
  );
  await page.goto(appPath);
  await expect(page).toHaveURL(/\/giris\?/);
  expect(new URL(page.url()).searchParams.get('next')).toBe(`/bildirim-ac${appPath}`);
});
