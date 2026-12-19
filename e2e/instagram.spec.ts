import type { Page, Request } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, INSTAGRAM_DELETION_CODE, INSTAGRAM_USERNAME } from './fixtures';
import { expect, test } from './test';

/**
 * WEB-152 (BE-226): kulübün Instagram hesabını bağlaması. Instagram yerine Go'nun sahte sağlayıcısının yaptığı taklit
 * edilir: onay adresi doğrudan bu sitenin dönüş adresidir (`?code=…&state=…`). Panelin öteki hâlleri (bağlı, kopuk)
 * `mobile-a11y.spec.ts`'te.
 */
const T = tr.instagram;
const PANEL = `/kulup/${CLUB_ID}/etkinlik-onerileri`;
const RETURN = '/instagram-baglantisi';
const API = `**/api/v1/orgs/${CLUB_ID}/instagram-connection`;
const CODE = 'e2e-onay-kodu';
const STATE = 'e2e-onay-durumu';
const GRANTED = `?code=${CODE}&state=${STATE}`;

test.use({ signedIn: true });

/** Panelden başlatır; "Instagram" tarayıcıyı `query` ile geri gönderir. */
async function startAndReturn(page: Page, query: string) {
  await page.route(`${API}/authorize`, (route) =>
    route.fulfill({
      json: {
        authorize_url: `${new URL(page.url()).origin}${RETURN}${query}`,
        expires_at: '2026-11-02T10:10:00Z',
      },
    }),
  );
  await page.goto(PANEL);
  const section = page.getByRole('region', { name: T.title, exact: true });
  await expect(section.getByText(T.consent)).toBeVisible();
  await section.getByRole('button', { name: T.connect, exact: true }).click();
}

/** Tamamlama isteklerinin gövdeleri; `answer` verilirse Go'nun yanıtı odur. */
async function completions(page: Page, answer?: { status: number; code: string }) {
  const bodies: unknown[] = [];
  await page.route(API, (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    bodies.push(route.request().postDataJSON());
    if (!answer) return route.fallback();
    return route.fulfill({
      status: answer.status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ type: `urn:koro:problem:${answer.code}`, ...answer }),
    });
  });
  return bodies;
}

const title = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

test('proxy kodu adres parçasına taşır; yanıtlar no-store ve no-referrer', async ({ request }) => {
  const first = await request.get(`${RETURN}${GRANTED}`, { maxRedirects: 0 });
  expect(first.status()).toBe(303);
  expect(first.headers()['location']).toBe(`${RETURN}#code=${CODE}&state=${STATE}`);
  const page = await request.get(RETURN);
  expect(page.status()).toBe(200);
  for (const response of [first, page]) {
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['referrer-policy']).toBe('no-referrer');
    expect(response.headers()['x-robots-tag']).toContain('noindex');
  }
});

test('bağla → onay → dönüş: kod yalnız bir kez ve yalnız gövdede; adreste, depoda, yenilemede yok', async ({
  page,
}) => {
  const bodies = await completions(page);
  const requests: Request[] = [];
  page.on('request', (request) => requests.push(request));
  await startAndReturn(page, GRANTED);

  await expect(title(page, T.return.connectedTitle)).toBeVisible();
  await expect(page.getByText(`@${INSTAGRAM_USERNAME}`)).toBeVisible();
  expect(bodies).toEqual([{ code: CODE, state: STATE }]);
  await expect(page).toHaveURL(new RegExp(`${RETURN}$`));
  expect(await page.evaluate(() => window.sessionStorage.length)).toBe(0);
  expect(await page.content()).not.toContain(CODE);

  // Kodu taşıyan tek adres Instagram'ın döndüğü ilk istek; hiçbir başlıkta (Referer, yönlendirici durumu) yok.
  const origin = new URL(page.url()).origin;
  const carrying = requests.filter((r) => r.url().split('#')[0]!.includes(CODE));
  expect(carrying.map((r) => r.url())).toEqual([`${origin}${RETURN}${GRANTED}`]);
  for (const r of requests.slice(requests.indexOf(carrying[0]!))) {
    if (!/^https?:/.test(r.url())) continue;
    expect(new URL(r.url()).origin, 'üçüncü taraf istek yok').toBe(origin);
    expect(JSON.stringify(r.headers())).not.toContain(CODE);
  }

  await page.reload();
  await expect(title(page, T.return.incompleteTitle)).toBeVisible();
  expect(bodies).toHaveLength(1);
});

test('sonuçtan panele dönülür; adres geri gelmez', async ({ page }) => {
  await startAndReturn(page, GRANTED);
  await page.getByRole('link', { name: T.return.backLink, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${PANEL}$`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${RETURN}$`));
});

test('kullanıcı vazgeçti: istek gitmez', async ({ page }) => {
  const bodies = await completions(page);
  await startAndReturn(page, '?error=access_denied&error_reason=user_denied');
  await expect(title(page, T.return.deniedTitle)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${RETURN}$`));
  expect(bodies).toEqual([]);
});

const E = tr.errors;
for (const [status, code, text] of [
  [422, 'ingest.instagram_state_invalid', E.ingest.instagram_state_invalid],
  [409, 'ingest.instagram_connected_elsewhere', E.ingest.instagram_connected_elsewhere],
  [403, 'forbidden', E.forbidden],
  [503, 'ingest.instagram_off', E.ingest.instagram_off],
] as const) {
  test(`dönüşte ${status} ${code}: sade metin, yineleme yok`, async ({ page }) => {
    const bodies = await completions(page, { status, code });
    await startAndReturn(page, GRANTED);
    await expect(title(page, T.return.failedTitle)).toBeVisible();
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    expect(bodies).toHaveLength(1);
  });
}

test('başkasının gönderdiği dönüş adresi: kulüp kaydı yok, istek gitmez', async ({ page }) => {
  const bodies = await completions(page);
  await page.goto(`${RETURN}${GRANTED}`);
  await expect(title(page, T.return.incompleteTitle)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${RETURN}$`));
  expect(bodies).toEqual([]);
});

test.describe('veri silme açıklaması (INGEST_INSTAGRAM_DELETION_URL)', () => {
  test.use({ signedIn: false });
  const D = T.deletion;
  const DELETION = '/instagram-veri-silme';

  test('oturumsuz açılır: onay kodu, iletişim, KVKK başvurusu ve aydınlatma metni', async ({
    page,
    request,
  }) => {
    const first = await request.get(`${DELETION}?code=${INSTAGRAM_DELETION_CODE}`, {
      maxRedirects: 0,
    });
    expect(first.status()).toBe(303);
    expect(first.headers()['location']).toBe(`${DELETION}#code=${INSTAGRAM_DELETION_CODE}`);
    const opened = await request.get(DELETION);
    for (const response of [first, opened]) {
      expect(response.headers()['cache-control']).toContain('no-store');
      expect(response.headers()['referrer-policy']).toBe('no-referrer');
      expect(response.headers()['x-robots-tag']).toContain('noindex');
    }

    await page.goto(`${DELETION}?code=${INSTAGRAM_DELETION_CODE}`);
    await expect(title(page, D.title)).toBeVisible();
    const main = page.locator('main#main');
    await expect(main.getByText(INSTAGRAM_DELETION_CODE, { exact: true })).toBeVisible();
    await expect(main.getByRole('link', { name: 'bot@koro.example', exact: true })).toHaveAttribute(
      'href',
      'mailto:bot@koro.example',
    );
    await expect(main.getByRole('link', { name: D.requestLink, exact: true })).toHaveAttribute(
      'href',
      '/ayarlar/kvkk',
    );
    await expect(main.getByRole('link', { name: D.noticeLink, exact: true })).toHaveAttribute(
      'href',
      '/aydinlatma-metni',
    );
  });

  test('biçime uymayan metin sayfaya yansımaz', async ({ page }) => {
    await page.goto(`${DELETION}?code=bizi-hemen-ara`);
    await expect(title(page, D.title)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${DELETION}$`));
    await expect(page.getByText(D.code, { exact: true })).toHaveCount(0);
    expect(await page.content()).not.toContain('bizi-hemen-ara');
  });
});
