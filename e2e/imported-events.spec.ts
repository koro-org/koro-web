import tr from '@/messages/tr.json' with { type: 'json' };

import {
  CLUB_ID,
  EVENT_ID,
  IMPORTED_EVENT_ID,
  IMPORTED_EVENT_TITLE,
  IMPORTED_SOURCE_HOST,
  UNIVERSITY_ID,
} from './fixtures';
import { expect, test } from './test';

/**
 * WEB-092 (BE-210, Q-68): otomatik toplanan etkinlikler. Taklitte üniversite sayfası ve kulüp önerileri sabit tek kayıt
 * (`fixtures.ts`); bütün yeni sayfalar 360 px + axe rota envanterinde. Bot sayfasının iletişimi `playwright.config.ts`
 * `KORO_BOT_CONTACT`'tan.
 */
const T = tr.importedEvents;

test('bot sayfası: User-Agent bu sitenin adresiyle, robots.txt örneği, ayardaki iletişim; altbilgiden açılır', async ({
  page,
}) => {
  await page.goto('/urunlerimiz');
  await page.getByRole('contentinfo').getByRole('link', { name: tr.footer.bot }).click();
  await expect(page).toHaveURL(/\/bot$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.bot.title);
  await expect(page.getByText(/^KoroBot\/1\.0 \(\+https?:\/\/[^/]+\/bot\)$/)).toBeVisible();
  await expect(page.locator('pre')).toHaveText('User-agent: KoroBot\nDisallow: /');
  await expect(page.getByRole('link', { name: 'bot@koro.example' })).toHaveAttribute(
    'href',
    'mailto:bot@koro.example',
  );
});

test('üniversite sayfası: ayrı kart (etiket, kaynak, kayıt düğmesi yok) ve gerekçeli kaldırma isteği', async ({
  page,
}) => {
  const bodies: unknown[] = [];
  await page.route(`**/api/v1/imported-events/${IMPORTED_EVENT_ID}/removal-requests`, (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, body: '' });
  });
  await page.goto(`/universiteler/${UNIVERSITY_ID}`);
  const section = page.getByRole('region', { name: T.sectionTitle });
  const card = section.getByRole('article', { name: IMPORTED_EVENT_TITLE });
  await expect(card.getByText(T.label.replace('{host}', IMPORTED_SOURCE_HOST))).toBeVisible();
  const source = card.getByRole('link', { name: new RegExp(`^${T.source}`) });
  await expect(source).toHaveAttribute('href', new RegExp(`^https://${IMPORTED_SOURCE_HOST}/`));
  await expect(source).toHaveAttribute('target', '_blank');
  await expect(source).toHaveAttribute('rel', 'nofollow noopener');
  await expect(card.getByRole('img')).toHaveCount(0);
  await expect(card.getByRole('button', { name: tr.registration.start })).toHaveCount(0);

  await card.getByRole('button', { name: T.removal.open }).click();
  await expect(card.getByRole('textbox')).toHaveCount(0);
  await card.getByRole('radio', { name: T.removal.reasons.personal_data }).check();
  await card.getByRole('button', { name: T.removal.submit, exact: true }).click();
  await expect(card.getByRole('status')).toHaveText(T.removal.done);
  expect(bodies).toEqual([{ reason: 'personal_data' }]);
});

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
    // 360 px: panel gezinmesi açılır menüde (NavDisclosure, WEB-048).
    await page.getByRole('button', { name: tr.org.shell.menu, exact: true }).click();
    await expect(
      page.getByRole('navigation', { name: tr.org.nav.label }).getByRole('link', {
        name: tr.org.nav.importedEvents,
      }),
    ).toHaveAttribute('aria-current', 'page');
    const item = page.getByRole('article', { name: IMPORTED_EVENT_TITLE });
    await expect(item.getByText(/Robotik Atölyesi, Mühendislik Fakültesi B-204/)).toBeVisible();
    await item.getByRole('button', { name: T.suggestions.promote }).click();
    await expect(page).toHaveURL(new RegExp(`/kulup/${CLUB_ID}/etkinlikler/${EVENT_ID}$`));
  });
});
