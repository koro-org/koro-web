import { randomUUID } from 'node:crypto';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import {
  CLUB_ID,
  EVENT_ID,
  IMPORTED_EVENT_ID,
  IMPORTED_EVENT_TITLE,
  IMPORTED_SOURCE_HOST,
  UNIVERSITY_ID,
} from './fixtures';
import { MOCK_API_PORT } from './global-setup';
import { expect, loadedMain, test } from './test';

/**
 * WEB-092 (BE-210, Q-68) + Faz A (07 Ç-4, Ç-15; WEB-094/099/100): otomatik toplanan etkinlikler. Taklitte üniversite
 * sayfası ve kulüp önerileri sabit tek kayıt (`fixtures.ts`); bütün sayfalar 360 px + axe rota envanterinde.
 */
const T = tr.importedEvents;
const S = tr.sources;

test('kaynaklar: altbilgiden açılır; içindekiler, KoroBot bölümü #korobot çapasında (S1 B28 taslağı)', async ({
  page,
}) => {
  await page.goto('/urunlerimiz');
  await page.getByRole('contentinfo').getByRole('link', { name: tr.footer.resources }).click();
  await expect(page).toHaveURL(/\/kaynaklar$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(S.title);
  const korobot = page.getByRole('region', { name: S.korobot.title });
  await expect(korobot).toHaveAttribute('id', 'korobot');
  await expect(korobot.locator('code')).toHaveText(['robots.txt', 'robots.txt']);
  await expect(korobot.getByRole('link', { name: 'bize yaz' })).toHaveAttribute(
    'href',
    'mailto:bot@koro.example',
  );
  await page
    .getByRole('navigation', { name: tr.legal.toc })
    .getByRole('link', { name: S.claim.title })
    .click();
  await expect(page).toHaveURL(/\/kaynaklar#sahiplen$/);
});

test('/bot kalıcı olarak /kaynaklar#korobot adresine yönlenir (User-Agent adresi değişmez)', async ({
  page,
}) => {
  const response = await page.request.get('/bot', { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers()['location']).toMatch(/\/kaynaklar#korobot$/);
  await page.goto('/bot');
  await expect(page).toHaveURL(/\/kaynaklar#korobot$/);
});

test('eski kaynak ayrıntısı kalıcı olarak kaynak listesinin yan paneline yönlenir (WEB-101)', async ({
  page,
}) => {
  const id = '0190a000-0000-7000-8000-000000000101';
  const response = await page.request.get(`/admin/toplama/kaynaklar/${id}`, { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers()['location']).toMatch(
    new RegExp(`/admin/toplama/kaynaklar\\?secili=${id}$`),
  );
});

test('üniversite sayfası: toplanan etkinlik Koro etkinliğiyle aynı kartta, kaynak rozeti; detayda "Paylaşımı gör" ve "Bildir"', async ({
  page,
}) => {
  const bodies: unknown[] = [];
  await page.route(`**/api/v1/imported-events/${IMPORTED_EVENT_ID}/removal-requests`, (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, body: '' });
  });
  await page.goto(`/universiteler/${UNIVERSITY_ID}`);
  const card = page.locator('article[data-kind="imported"]', { hasText: IMPORTED_EVENT_TITLE });
  await expect(card.getByText(IMPORTED_SOURCE_HOST)).toBeVisible();
  await expect(card.getByText(/Otomatik toplandı/)).toHaveCount(0);
  await expect(card.getByRole('button', { name: tr.registration.start })).toHaveCount(0);
  await card.getByRole('link', { name: IMPORTED_EVENT_TITLE }).click();

  await expect(page).toHaveURL(new RegExp(`/etkinlikler/toplanan/${IMPORTED_EVENT_ID}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(IMPORTED_EVENT_TITLE);
  // Etkinlik içeriğinde (yapışkan kayıt çubuğu dahil, `main` içinde) "Kayıt ol" yok; üst menüdeki hesap "Kayıt ol"u
  // ayrı bağlantıdır (oturumsuz site kabuğu).
  const main = page.getByRole('main');
  await expect(main.getByText(tr.registration.start)).toHaveCount(0);
  await expect(main.locator('[data-koro-eylem-cubugu]')).toBeVisible();
  const post = page.getByRole('link', { name: new RegExp(tr.events.detail.viewPost) });
  await expect(post).toHaveAttribute('href', new RegExp(`^https://${IMPORTED_SOURCE_HOST}/`));
  await expect(post).toHaveAttribute('target', '_blank');

  await page.getByRole('button', { name: T.removal.open }).click();
  const dialog = page.getByRole('dialog', { name: T.removal.title });
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  const send = dialog.getByRole('button', { name: T.removal.submit, exact: true });
  const group = dialog.getByRole('radiogroup', { name: T.removal.reason });
  const radio = group.getByRole('radio', { name: T.removal.reasons.personal_data });
  const normal = await radio.evaluate((el) => getComputedStyle(el).borderTopColor);
  await send.click();
  await expect(group).toHaveAttribute('aria-invalid', 'true');
  const error = await group.locator('p').evaluate((el) => getComputedStyle(el).color);
  expect(error).not.toBe(normal);
  for (const option of await group.getByRole('radio').all()) {
    await expect(option).toHaveCSS('border-top-color', error);
  }
  expect(bodies).toEqual([]);
  await radio.check();
  await expect(group).not.toHaveAttribute('aria-invalid', 'true');
  await expect(group.getByRole('radio', { checked: false }).first()).toHaveCSS(
    'border-top-color',
    normal,
  );
  await send.click();
  await expect(dialog.getByRole('status')).toContainText(T.removal.done);
  expect(bodies).toEqual([{ reason: 'personal_data' }]);
});

for (const { prefix, messages, colorScheme, width } of [
  { prefix: '', messages: tr, colorScheme: 'light', width: 360 },
  { prefix: '/en', messages: en, colorScheme: 'dark', width: 1280 },
] as const) {
  test(`kaynağında iptal edilen etkinlik: yalın sayfa (${width} px, ${colorScheme})`, async ({
    page,
    request,
  }) => {
    const id = randomUUID();
    const setState = async (state: 'published' | 'cancelled' | 'expired') => {
      const url = `http://127.0.0.1:${MOCK_API_PORT}/__fixtures/imported-events/${id}/${state}`;
      expect((await request.put(url)).status()).toBe(204);
    };
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme });
    await setState('published');
    await page.goto(`${prefix}/etkinlikler/toplanan/${id}`);
    const published = await loadedMain(page);
    await expect(published.getByRole('heading', { level: 1 })).toHaveText(IMPORTED_EVENT_TITLE);
    await expect(published.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await expect(published.locator('[data-koro-eylem-cubugu]')).toHaveCount(1);

    await setState('cancelled');
    await page.reload();
    const main = await loadedMain(page);
    const title = messages.errors.ingest.source_cancelled;
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(`${title} · ${messages.common.appName}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(main.locator('img, a, button, [data-koro-eylem-cubugu]')).toHaveCount(0);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );

    await setState('expired');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      messages.errorPages.notFound.title,
    );
  });
}

test.describe('oturumlu', () => {
  test.use({ signedIn: true });

  test('kulüp paneli: öneri kanıt alıntısıyla; taslağa çevir → etkinlik düzenleyicisi', async ({
    page,
  }) => {
    await page.route(
      `**/api/v1/orgs/${CLUB_ID}/imported-events/${IMPORTED_EVENT_ID}/promote`,
      (route) =>
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ imported_event_id: IMPORTED_EVENT_ID, event_id: EVENT_ID }),
        }),
    );
    await page.goto(`/kulup/${CLUB_ID}/etkinlik-onerileri`);
    // Öneriler, Etkinlikler öğesinin sekmesi (07 §3.3, WEB-096): içerik üstündeki sekme şeridinde seçili.
    await expect(
      page.getByRole('navigation', { name: tr.org.nav.items.events }).getByRole('link', {
        name: tr.org.nav.tabs.importedEvents,
      }),
    ).toHaveAttribute('aria-current', 'page');
    const item = page.getByRole('article', { name: IMPORTED_EVENT_TITLE });
    await expect(item.getByText(/Robotik Atölyesi, Mühendislik Fakültesi B-204/)).toBeVisible();
    await item.getByRole('button', { name: T.suggestions.promote }).click();
    await expect(page).toHaveURL(new RegExp(`/kulup/${CLUB_ID}/etkinlikler/${EVENT_ID}$`));
  });
});
