import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, test } from './test';

/**
 * WEB-079: altbilgiden sorumlu ifşa sayfası; iletişim adresi security.txt ile aynı ayardan
 * (`playwright.config.ts` `KORO_SECURITY_CONTACT`). 360 px + axe rota envanterinde; boş durum ve noindex birim testinde.
 */
test('altbilgiden güvenlik açığı bildirimi: iletişim bağlantısı ve bölümler', async ({ page }) => {
  await page.goto('/urunlerimiz');
  await page.getByRole('contentinfo').getByRole('link', { name: tr.footer.security }).click();
  await expect(page).toHaveURL(/\/guvenlik$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.legal.nav.security);
  await expect(page.getByRole('link', { name: 'guvenlik@koro.example' })).toHaveAttribute(
    'href',
    'mailto:guvenlik@koro.example',
  );
  for (const name of [
    tr.disclosure.report.title,
    tr.disclosure.scope.title,
    tr.disclosure.response.title,
    tr.disclosure.safeHarbor.title,
  ]) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
});

test('security.txt aynı iletişimi verir, Policy bu sayfayı gösterir', async ({ request }) => {
  const res = await request.get('/.well-known/security.txt');
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toMatch(/^Contact: mailto:guvenlik@koro\.example$/m);
  expect(body).toMatch(/^Policy: https?:\/\/[^/]+\/guvenlik$/m);
});
