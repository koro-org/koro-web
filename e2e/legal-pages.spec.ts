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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.legal.nav.privacy_notice);
  await expect(
    page
      .getByRole('navigation', { name: tr.legal.nav.label })
      .getByRole('link', { name: tr.legal.nav.privacy_notice }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('main')).toContainText(LEGAL_PRIVACY_NOTICE.version);
  await expect(page.locator('main time')).toHaveAttribute(
    'datetime',
    LEGAL_PRIVACY_NOTICE.published_at,
  );
  await expect(page.getByText('E2E sınama gövdesi', { exact: false })).toBeVisible();
});

test('WEB-081: Markdown gövdesi biçimli, ham HTML / javascript: / görsel kapalı', async ({
  page,
}) => {
  await page.goto('/aydinlatma-metni');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2, name: 'Saklama süreleri' })).toBeVisible();
  await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1);
  const table = main.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['Veri', 'Süre']);
  await expect(table.getByRole('cell', { name: '10 yıl' })).toHaveClass(/text-right/);
  const body = main.locator('div[lang]'); // NoticeBody
  await expect(body.locator('[style]')).toHaveCount(0); // CSP: satır içi stil yok (ihlal denetimi de sıfır ister)
  const link = main.getByRole('link', { name: 'KVKK Kurumu' });
  await expect(link).toHaveAttribute('href', 'https://www.kvkk.gov.tr/');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(main.getByRole('link', { name: 'tıkla' })).toHaveCount(0);
  await expect(main.getByText('tıkla')).toBeVisible();
  await expect(body.locator('script, img')).toHaveCount(0);
  await expect(main.getByText('<script>window.__e2eXss = 1</script>')).toBeVisible();
  expect(await page.evaluate(() => (window as { __e2eXss?: number }).__e2eXss)).toBeUndefined();
});

test('yayımlı metin yokken: boş durum, tarih ve sürüm yok', async ({ page }) => {
  await page.goto('/kullanim-kosullari');
  await expect(page).toHaveURL(/\/kullanim-kosullari$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.legal.nav.terms_of_use);
  await expect(page.getByText(tr.legal.notPublished)).toBeVisible();
  await expect(page.locator('main time')).toHaveCount(0);
});
