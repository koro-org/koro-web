import type { Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  CLUB_ID,
  CLUB_SLUG,
  COMPANY_ID,
  CONVERSATION_ID,
  CONVERSATION_SUBJECT,
  TERMS_NOTICE_ID,
} from './fixtures';
import { expect, loadedMain, test } from './test';

/**
 * Tetikleyicisiz (programdan) açılan pencereler kapanınca odak yerine döner (WEB-219): açan düğmeye, menüden
 * açıldıysa menünün düğmesine; öğe kalktıysa listedeki komşusuna ya da bölümüne. `body`'de kalmaz.
 */
test.use({ signedIn: true, reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });

const C = tr.conversations.detail;
const F = tr.follows.actions;
const Q = tr.admin.ingest.queue;
const SRC = tr.admin.ingest.sources;
const SOURCES = '/admin/toplama/kaynaklar';
/** İlk kartı okur eylemli gelen akış (fırsat süzgeci; fikstürde `viewer` var). */
const FEED = '/duyurular?tur=firsat';
const QUEUE = '/admin/toplama/etkinlikler';

const exact = (name: string) => ({ name, exact: true });
const button = (page: Page, name: string) =>
  page.locator('main:visible').getByRole('button', exact(name));

const toasts = (page: Page) =>
  page.getByRole('region', exact(tr.ui.toastRegion.replace('{hotkey}', 'F8')));

async function go(page: Page, path: string) {
  await page.goto(path);
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
}

/** Düğmeyle açar; odağın döneceği düğmeyi verir. */
async function byButton(target: Locator) {
  await target.press('Enter');
  return target;
}

/** Menü öğesiyle açar; odağın döneceği yer menünün düğmesidir. */
async function byMenu(page: Page, menu: Locator, item: string) {
  await menu.press('Enter');
  await page.getByRole('menuitem', exact(item)).press('Enter');
  return menu;
}

const CASES: readonly [string, string, (page: Page) => Promise<Locator>][] = [
  [
    'takibi bırakma onayı',
    `/kulupler/${CLUB_ID}-${CLUB_SLUG}`,
    async (page) => {
      const follow = button(page, F.follow);
      if (await follow.count()) {
        await follow.click();
        // "Takip ediliyor" bildirimi Escape'i kendisi karşılar.
        await toasts(page).getByRole('button').first().click();
        await expect(toasts(page).getByRole('listitem')).toHaveCount(0);
      }
      return byButton(button(page, F.following));
    },
  ],
  [
    'konuşmayı kapatma (öğrenci)',
    `/mesajlar/${CONVERSATION_ID}`,
    (page) => byMenu(page, button(page, C.menu), C.close),
  ],
  [
    'mesaj şikâyeti',
    `/mesajlar/${CONVERSATION_ID}`,
    (page) => byMenu(page, button(page, C.menu), C.report),
  ],
  [
    'şirketi engelleme',
    `/mesajlar/${CONVERSATION_ID}`,
    (page) => byMenu(page, button(page, C.menu), tr.kvkk.blocks.block),
  ],
  [
    'konuşmayı kapatma (şirket)',
    `/sirket/${COMPANY_ID}/konusmalar/${CONVERSATION_ID}`,
    (page) => byButton(button(page, C.close)),
  ],
  [
    'duyuruyu gizleme',
    FEED,
    (page) => byMenu(page, button(page, tr.feed.menu).first(), tr.feed.hide.action),
  ],
  [
    'duyuru şikâyeti',
    FEED,
    (page) => byMenu(page, button(page, tr.feed.menu).first(), tr.feed.report.openPost),
  ],
  ['kısayol yardımı', QUEUE, (page) => byButton(button(page, Q.shortcuts.open))],
  ['kaynak ekleme paneli', SOURCES, (page) => byButton(button(page, SRC.add))],
  [
    'menüden açılan kaynak paneli',
    SOURCES,
    (page) => byMenu(page, button(page, tr.ui.moreActions).first(), SRC.pilotMenu),
  ],
  [
    'komut paleti',
    SOURCES,
    (page) => byButton(page.getByRole('banner').getByRole('button', { name: tr.panel.search })),
  ],
];

const windowOf = (page: Page) => page.locator('[role="dialog"], [role="alertdialog"]');

for (const [name, path, open] of CASES) {
  test(`${name}: kapanınca odak açan düğmede`, async ({ page }) => {
    await go(page, path);
    const opener = await open(page);
    await expect(windowOf(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(windowOf(page)).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
}

test('kaynak paneli: kapanınca odak satırın bağlantısında', async ({ page }) => {
  await go(page, SOURCES);
  const link = page.locator('main:visible').getByRole('table').getByRole('link').first();
  await link.press('Enter');
  await expect(windowOf(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(windowOf(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/secili=/);
  await expect(link).toBeFocused();
});

test('eylem açan düğmeyi kaldırırsa odak bulunduğu bölümde (şirket konuşmayı kapatır)', async ({
  page,
}) => {
  await go(page, `/sirket/${COMPANY_ID}/konusmalar/${CONVERSATION_ID}`);
  await page.route('**/api/v1/orgs/*/conversations/*/close', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        conversation_id: CONVERSATION_ID,
        contact_request_id: CONVERSATION_ID,
        subject: CONVERSATION_SUBJECT,
        status: 'closed',
        can_send: false,
        muted: false,
        unread_count: 0,
        last_activity_at: '2026-11-02T09:00:00Z',
        created_at: '2026-11-01T09:00:00Z',
        student_name: { first_name: 'Deniz', last_name: 'Yılmaz' },
      }),
    }),
  );
  const close = button(page, C.close);
  await close.press('Enter');
  await windowOf(page).getByRole('button', exact(C.close)).press('Enter');
  await expect(windowOf(page)).toHaveCount(0);
  await expect(close).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="konusma-ad"]')).toBeFocused();
});

test('inceleme kuyruğu: silmekten vazgeçince menü düğmesi, silince sıradaki kaydın paneli', async ({
  page,
}) => {
  await go(page, QUEUE);
  const rows = page.getByRole('region', exact(Q.list)).getByRole('listitem');
  const count = await rows.count();
  expect(count).toBeGreaterThan(1);
  await rows.first().getByRole('link').press('Enter');
  const more = button(page, Q.actions.more);
  const ask = async () => {
    await byMenu(page, more, Q.actions.delete);
    await expect(windowOf(page)).toBeVisible();
  };
  await ask();
  await page.keyboard.press('Escape');
  await expect(windowOf(page)).toHaveCount(0);
  await expect(more).toBeFocused();

  await ask();
  await windowOf(page).getByRole('button', exact(Q.deleteDialog.confirm)).press('Enter');
  await expect(rows).toHaveCount(count - 1);
  await expect(more).toBeFocused();
});

for (const accept of [false, true]) {
  test(`koşul kabulü kartı: ${accept ? 'kabul edince' : 'vazgeçince'} odak açan düğmede`, async ({
    page,
  }) => {
    const T = tr.terms;
    let accepted = false;
    let calls = 0;
    await go(page, '/bildirimler');
    await page.route('**/api/v1/me/notifications/read-all', (route) => {
      calls += 1;
      return accepted
        ? route.fulfill({ status: 204 })
        : route.fulfill({
            status: 403,
            contentType: 'application/problem+json',
            body: JSON.stringify({ code: 'consent.terms_acceptance_required', status: 403 }),
          });
    });
    await page.route('**/api/v1/me', (route) =>
      route.fulfill({
        json: {
          terms: { acceptance_required: true, current_notice_version_id: TERMS_NOTICE_ID },
        },
      }),
    );
    await page.route('**/api/v1/me/terms-acceptances', (route) => {
      accepted = true;
      return route.fallback();
    });
    const opener = button(page, tr.notifications.markAllRead);
    await opener.press('Enter');
    const card = page.getByRole('region', exact(T.prompt.title));
    await expect(card.getByRole('heading', exact(T.prompt.title))).toBeFocused();
    if (accept) {
      await card.getByLabel(T.gate.accept).check();
      await card.getByRole('button', exact(T.gate.submit)).press('Enter');
    } else {
      await card.getByRole('button', exact(T.prompt.cancel)).press('Enter');
    }
    await expect(card).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect.poll(() => calls).toBe(accept ? 2 : 1);
  });
}
