import tr from '@/messages/tr.json' with { type: 'json' };

import { fmt } from './data';
import { DEMO, RUN } from './env';
import { myOrgId, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Segment + hedefli duyuru sayımı (kritik akış 6): şirket sahibi (MFA'lı oturum; 03 k-mfa) sınıf boyutlu segment
 * tanımlar, kitleyi saydırır (`countAudience`), kaydeder (`createSegment`); hedefli gönderi sayfasında segmenti
 * seçince Go'nun son tahmini görünür. Demo şirketin `targeted_post` hakkı var (koro-backend `db/seed`).
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

test('şirket segment tanımlayıp kitleyi sayar, hedefli gönderide segmentin tahmini görünür', async ({
  page,
}) => {
  await signInWithMfa(page, DEMO.companyOwner);
  const orgId = await myOrgId(page, 'company', 'company_owner');
  const name = `Gerçek uçtan uca segmenti ${RUN}`;

  await page.goto(`/sirket/${orgId}/segmentler`);
  const main = page.getByRole('main');
  await main.getByLabel(tr.segments.form.name, { exact: true }).fill(name);
  for (const year of [1, 2, 3, 4]) {
    await main
      .getByLabel(fmt(tr.segments.definition.yearOption, { year }), { exact: true })
      .check();
  }
  await main.getByRole('button', { name: tr.outreach.count.count, exact: true }).click();
  await expect(main.getByText(tr.outreach.count.result)).toBeVisible();
  await main.getByRole('button', { name: tr.segments.form.create, exact: true }).click();
  await page.waitForURL(new RegExp(`/sirket/${orgId}/segmentler/${UUID}$`));

  await page.goto(`/sirket/${orgId}/duyurular/hedefli`);
  const targeted = tr.postsManage.targeted;
  await main.getByLabel(targeted.segmentSource, { exact: true }).check();
  await main.getByLabel(targeted.segment, { exact: true }).selectOption({ label: name });
  await expect(main.getByText(targeted.segmentEstimate)).toBeVisible();
});
