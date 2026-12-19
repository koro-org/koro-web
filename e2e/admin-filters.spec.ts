import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, loadedMain, test } from './test';

test.use({ signedIn: true, viewport: { width: 390, height: 844 } });

test('şikâyetlerde ilk satır dar ekranda görünür ve seçimler birlikte temizlenir', async ({
  page,
}) => {
  const path = '/admin/moderasyon/sikayetler';
  await page.goto(path);
  const main = await loadedMain(page);
  const row = main.locator('a[href*="/moderasyon/sikayetler/"]').first();
  await expect(row).toBeInViewport();
  const filters = main.locator('summary').filter({ hasText: tr.admin.moderation.reports.filters });
  await filters.click();
  await main.getByRole('link', { name: tr.admin.moderation.reasonCodes.spam, exact: true }).click();
  await expect(page).toHaveURL(path + '?neden=spam');
  await expect(filters).toContainText(tr.admin.moderation.reasonCodes.spam);
  await filters.click();
  await main.getByRole('link', { name: tr.admin.moderation.targets.post, exact: true }).click();
  await expect(page).toHaveURL(path + '?neden=spam&hedef=post');
  await main.getByRole('link', { name: tr.koro.panelSayfa.clearFilters }).click();
  await expect(page).toHaveURL(path);
});

test('gelen havalelerde arama alanı ilk ekrandadır', async ({ page }) => {
  await page.goto('/admin/finans/gelen-havaleler?durum=unmatched');
  const main = await loadedMain(page);
  await expect(
    main.getByRole('textbox', { name: tr.admin.finance.transfers.search.q, exact: true }),
  ).toBeInViewport({ ratio: 1 });
});
