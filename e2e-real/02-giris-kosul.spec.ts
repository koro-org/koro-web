import tr from '@/messages/tr.json' with { type: 'json' };

import { DEMO } from './env';
import { acceptTerms, signIn } from './session';
import { expect, test } from './test';

/**
 * Giriş + koşul kabulü (kritik akış 2): demo hesaplarının kabul kaydı yok (koro-backend `db/seed` `notice()`), Go
 * `getMe.terms.acceptance_required` der → `TermsGate` içerik yerine kabul ekranı çizer → `acceptTerms` → içerik.
 * Taze yığın ister: demo öğrencinin ilk girişi bu dosyada olmalı (dosyalar ad sırasıyla koşar).
 */
test('demo öğrenci girer, güncel kullanım koşullarını kabul eder ve panele geçer', async ({
  page,
}) => {
  await signIn(page, DEMO.student, { acceptTerms: false });
  await page.goto('/panel');
  const gate = page.getByRole('heading', { level: 1, name: tr.terms.gate.title });
  await expect(gate).toBeVisible();
  await acceptTerms(page);
  await page.reload();
  await expect(page.locator('main#main h1')).toBeVisible();
  await expect(gate).toHaveCount(0);
});
