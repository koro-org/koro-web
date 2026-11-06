import tr from '@/messages/tr.json' with { type: 'json' };

import { LEGAL_PRIVACY_NOTICE } from './fixtures';
import { expect, test } from './test';

/**
 * WEB-073: oturumsuz okur yürürlükteki metni görür, yayımlı metin yokken sayfa bunu dürüstçe söyler. Taklit: aydınlatma
 * yayımlı, koşullar yayımsız (`e2e/fixtures.ts`). 360 px + axe rota envanterinde; noindex birim testinde (e2e'de
 * `KORO_NOINDEX=true`).
 */
test('altbilgiden aydınlatma metni: başlık, sürüm, yürürlük tarihi, gövde', async ({ page }) => {
  await page.goto('/urunlerimiz');
  await page
    .getByRole('contentinfo')
    .getByRole('link', { name: tr.legal.privacy_notice.title })
    .click();
  await expect(page).toHaveURL(/\/aydinlatma-metni$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(LEGAL_PRIVACY_NOTICE.title);
  await expect(page.getByRole('main')).toContainText(LEGAL_PRIVACY_NOTICE.version);
  await expect(page.locator('main time')).toHaveAttribute(
    'datetime',
    LEGAL_PRIVACY_NOTICE.published_at,
  );
  await expect(page.getByText('E2E sınama gövdesi', { exact: false })).toBeVisible();
});

test('yayımlı metin yokken: boş durum, tarih ve sürüm yok', async ({ page }) => {
  await page.goto('/kullanim-kosullari');
  await expect(page).toHaveURL(/\/kullanim-kosullari$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.legal.terms_of_use.title);
  await expect(page.getByText(tr.legal.terms_of_use.empty)).toBeVisible();
  await expect(page.locator('main time')).toHaveCount(0);
});
