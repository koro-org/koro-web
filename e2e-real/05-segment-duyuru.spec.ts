import tr from '@/messages/tr.json' with { type: 'json' };

import { orgPanelPaths } from '@/lib/routes';

import { fmt } from './data';
import { DEMO, RUN } from './env';
import { myOrgId, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Segment + hedefli duyuru sayımı (kritik akış 6): şirket sahibi (MFA'lı oturum; 03 k-mfa) sınıf boyutlu segment
 * tanımlar, kitleyi saydırır (`countAudience`), kaydeder (`createSegment`); hedefli gönderi sayfasında segmenti
 * "Duyuru yaz" sihirbazının Kime? adımında seçince Go'nun son tahmini görünür. Demo şirketin `targeted_post` hakkı var (koro-backend `db/seed`).
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

test('şirket segment tanımlayıp kitleyi sayar, hedefli gönderide segmentin tahmini görünür', async ({
  page,
}) => {
  await signInWithMfa(page, DEMO.companyOwner);
  const orgId = await myOrgId(page, 'company', 'company_owner');
  const name = `Gerçek uçtan uca segmenti ${RUN}`;

  // Kitle düzenleyicisi Duyurular → Kitleler altında (WEB-113; eski `/segmentler` 308): "Tahmini kitle" kartında "Say",
  // sayılınca düğme "Yeniden say" olur (aynı tanım yeniden sayılmaz).
  const paths = orgPanelPaths('company', orgId);
  await page.goto(paths.newSegment);
  const main = page.getByRole('main');
  await main.getByLabel(tr.segments.form.name, { exact: true }).fill(name);
  for (const year of [1, 2, 3, 4]) {
    await main
      .getByLabel(fmt(tr.segments.definition.yearOption, { year }), { exact: true })
      .check();
  }
  const count = tr.outreach.count.aside;
  await main.getByRole('button', { name: count.count, exact: true }).click();
  await expect(main.getByRole('button', { name: count.recount, exact: true })).toBeVisible();
  await main.getByRole('button', { name: tr.segments.form.create, exact: true }).click();
  await page.waitForURL(new RegExp(`${paths.segments}/${UUID}$`));

  await page.goto(paths.newTargetedPost);
  // "Duyuru yaz" sihirbazı (WEB-114): hedefli kitle seçili açılır; Kime? adımında kayıtlı kitlenin tahmini.
  const compose = tr.company.compose;
  await main.getByRole('button', { name: compose.next.audience, exact: true }).click();
  await main.getByLabel(compose.fields.segment, { exact: true }).selectOption({ label: name });
  await expect(main.getByText(compose.estimate.label, { exact: true })).toBeVisible();
});
