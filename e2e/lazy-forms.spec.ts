import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_SLUG, IMPORTED_EVENT_ID, UNCLAIMED_CLUB_SLUG } from './fixtures';
import { EVENT_KEY } from './routes';
import { expect, test } from './test';

/**
 * WEB-213: etkinlik ve kulüp ayrıntısının formları sayfayla değil, açılınca iner (`components/forms/lazy-form.tsx`).
 * İnemezse okur hatayı ve "Tekrar dene"yi görür; odak, formun sayfayla geldiği zamankiyle aynı yerdedir.
 */
test.use({ signedIn: true });

const CHUNKS = '**/_next/static/chunks/**';

const open = (name: string) => (page: Page) =>
  page.getByRole('button', { name, exact: true }).press('Enter');
/** Pencerede ilk odak başlığın yanındaki Kapat'ta (Radix). */
const dialog = (title: string) => (page: Page) => {
  const box = page.getByRole('dialog', { name: title });
  return { box, focus: box.getByRole('button', { name: tr.ui.close, exact: true }) };
};

const FORMS = [
  {
    name: 'etkinlik kaydı',
    path: `/etkinlikler/${EVENT_KEY}`,
    open: open(tr.registration.start),
    form: dialog(tr.registration.sheetTitle),
    submit: tr.registration.submit,
  },
  {
    name: 'toplanan etkinliği bildirme',
    path: `/etkinlikler/toplanan/${IMPORTED_EVENT_ID}`,
    open: open(tr.importedEvents.removal.open),
    form: dialog(tr.importedEvents.removal.title),
    submit: tr.importedEvents.removal.submit,
  },
  {
    name: 'kulübü sahiplenme',
    path: `/kulupler/${UNCLAIMED_CLUB_SLUG}`,
    open: open(tr.clubs.claim),
    form: dialog(tr.clubClaims.sheet.title),
    submit: tr.clubClaims.form.submit,
  },
  {
    name: 'kulübü şikâyet etme',
    path: `/kulupler/${CLUB_SLUG}`,
    open: async (page: Page) => {
      await page.locator('[data-slot="more-actions"] > summary').press('Enter');
      await open(tr.feed.report.openOrg)(page);
    },
    // Yerinde açılır: odak formun başlığında.
    form: (page: Page) => {
      const box = page.getByRole('group', { name: tr.feed.report.openOrg });
      return { box, focus: box.getByText(tr.feed.report.openOrg, { exact: true }) };
    },
    submit: tr.feed.report.submit,
  },
];

for (const { name, path, open, form, submit } of FORMS) {
  test(`${name}: açılınca iner, inemezse hata ve yeniden deneme`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');

    let blocked = 0;
    await page.route(CHUNKS, (route) => {
      blocked += 1;
      return route.abort();
    });
    await open(page);
    const { box, focus } = form(page);
    const error = box.getByRole('alert');
    await expect(error).toContainText(tr.errors.network);
    expect(blocked, 'form sayfayla inmemiş').toBeGreaterThan(0);
    await expect(focus).toBeFocused();
    const send = box.getByRole('button', { name: submit, exact: true });
    await expect(send).toHaveCount(0);

    await page.unroute(CHUNKS);
    await error.getByRole('button', { name: tr.appShell.actions.retry }).press('Enter');
    await expect(send).toBeEnabled();
    await expect(error).toHaveCount(0);
    expect(await box.evaluate((el) => el.contains(document.activeElement)), 'odak formda').toBe(
      true,
    );
  });

  test(`${name}: form gelince odak yerinde kalır`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await open(page);
    const { box, focus } = form(page);
    await expect(box.getByRole('button', { name: submit, exact: true })).toBeEnabled();
    await expect(focus).toBeFocused();
  });
}
