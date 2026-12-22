import type { Locator } from '@playwright/test';

import { ACTION_PARAM } from '@/features/audit/filters';
import tr from '@/messages/tr.json' with { type: 'json' };

import { longNamesURL } from '../playwright.config';
import { CLUB_ID, COMPANY_ID, UNIVERSITY_ID } from './fixtures';
import { LONG_NAMES_API_PORT } from './global-setup';
import { expect, loadedMain, test } from './test';

/**
 * WEB-213: işlem adları (`audit.actions`) panel düzenlerinden değil, onları gösteren ekrandan gelir. Ad inmezse ham kod
 * tek başına çizilir. Uzun adlı taklidin kayıtları sözlükteki kodları da taşır (`long-names.ts`). WEB-215: ilgili kaydın
 * türü (`audit.resources`) de aynı ekranlardan gelir.
 */
test.use({ signedIn: true });

const names: Record<string, string> = tr.audit.actions;
const known = [
  'messaging.contact_request.list_received',
  'identity.edu_verification.submit_document',
].map((action) => ({ action, name: names[action.replaceAll('.', '_')]! }));

const resourceNames: Record<string, string> = tr.audit.resources;
/** Uzun adlı taklidin sözlükteki türleri. */
const knownTypes = ['receivable_collection', 'event_export'];

/** Sözlükteki kod adıyla yazılır; anahtarın kendisi hiçbir yerde görünmez. */
async function expectNames(main: Locator) {
  const anyName = known.map(({ name }) => main.getByText(name)).reduce((a, b) => a.or(b));
  await expect(anyName.first()).toBeVisible();
  const text = await main.innerText();
  expect(text).not.toContain('audit.actions');
  expect(text).not.toContain('audit.resources');
  return text;
}

test.describe('kişinin ve kurumun kayıtları', () => {
  test.use({ baseURL: longNamesURL, apiPort: LONG_NAMES_API_PORT });

  test('güvenlik geçmişi: yalnız ad', async ({ page }) => {
    await page.goto('/ayarlar/guvenlik');
    const text = await expectNames(await loadedMain(page));
    for (const { action } of known) expect(text).not.toContain(action);
  });

  for (const path of [
    `/kulup/${CLUB_ID}/denetim`,
    `/universite/${UNIVERSITY_ID}/denetim`,
    `/sirket/${COMPANY_ID}/denetim`,
  ]) {
    test(`${path}: ad ve yanında kod`, async ({ page }) => {
      await page.goto(path);
      const main = await loadedMain(page);
      const text = await expectNames(main);
      expect(knownTypes.some((type) => text.includes(resourceNames[type]!))).toBe(true);
      for (const type of knownTypes) expect(text).not.toContain(type);
      for (const { action, name } of known) {
        const codes = main.locator('code').filter({ hasText: action });
        await expect(main.getByText(name, { exact: true })).toHaveCount(await codes.count());
      }
    });
  }
});

test('kurum denetim kaydı: süzgeç satırında da ad', async ({ page }) => {
  const [first] = known;
  await page.goto(`/kulup/${CLUB_ID}/denetim?${ACTION_PARAM}=${first!.action}`);
  const main = await loadedMain(page);
  await expect(main.getByText(first!.name, { exact: true }).first()).toBeVisible();
  expect(await main.innerText()).not.toContain('audit.actions');
});

test('yönetim denetim kaydı: arama sonucunda ad; istemci geçişiyle açılan sayfada da', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 }); // yan menü açık
  await page.goto('/admin/kullanicilar');
  await loadedMain(page);
  await page.evaluate(() => performance.mark('gecis'));
  await page.getByRole('button', { name: tr.admin.nav.groups.auditSettings }).click();
  await page.locator('a[href="/admin/denetim"]').first().click();
  await page.waitForURL('**/admin/denetim');
  await page.getByRole('button', { name: tr.admin.audit.search.last7 }).click();
  const results = page.getByRole('region', { name: tr.admin.audit.search.results });
  await expect(results.getByText(names.identity_session_create!, { exact: true })).toBeVisible();
  const type = 'platform_role_assignment';
  await expect(results.getByText(resourceNames[type]!, { exact: true })).toBeVisible();
  await expect(results.locator('code').filter({ hasText: type })).toBeVisible();
  await expect(results.locator('code').filter({ hasText: 'future_type' })).toBeVisible();
  expect(await page.evaluate(() => performance.getEntriesByName('gecis').length)).toBe(1);
});
