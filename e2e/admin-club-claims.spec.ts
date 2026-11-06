import tr from '@/messages/tr.json' with { type: 'json' };

import { PLATFORM_CLAIM_CLUB, REP_CLAIM_CLUB } from './fixtures';
import { expect, test } from './test';

const T = tr.university.claims;

/** WEB-077 (BE-184): liste satırında `approver`; platform yöneticisi formu yalnız kendi karar vereceği talepte görür. */
test.use({ signedIn: true });

test('temsilcinin talebinde form yok, platformun talebinde var', async ({ page }) => {
  await page.goto('/admin/sahiplik-talepleri');
  const rep = page.getByRole('article', { name: REP_CLAIM_CLUB, exact: true });
  await expect(rep.getByText(T.decidedByRep)).toBeVisible();
  await expect(rep.getByRole('button', { name: T.submit, exact: true })).toHaveCount(0);
  const own = page.getByRole('article', { name: PLATFORM_CLAIM_CLUB, exact: true });
  await expect(own.getByRole('button', { name: T.submit, exact: true })).toBeVisible();
  await expect(own.getByText(T.decidedByRep)).toHaveCount(0);
});
