import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import { fmt } from './data';
import { DEMO, RUN } from './env';
import { applyForCompany } from './onboarding';
import { myOrgId, openUser, registerAccount, signIn, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Şirket başvurusunun yönetici onayı (WEB-071; uyum #9, #116; 04 başvuruyu sınar). Yeni şirket hesabı başvurur (Go
 * oturumları kapatır), MFA ile girer ve panelde onay bekleyen bandını görür. Platform yöneticisi organizasyonlarda şirketi adıyla
 * bulur, başvurunun vergi bilgilerini görür ve doğrular (`adminVerifyOrg`): şirket etkinleşir, public sayfası açılır, sahibin
 * panelindeki inceleme uyarısı kalkar.
 */
test('platform yöneticisi şirket başvurusunu onaylar; şirket etkinleşir', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const name = `Gerçek Onay Yazılım ${RUN}`;
  const main = page.getByRole('main');
  // İncelemedeki şirkette kabuğun durum bandı (`OrgStatusBand`, A22): `main`'in dışında, her panel sayfasında aynı.
  const pending = page
    .getByRole('region', { name: tr.org.shell.statusLabel, exact: true })
    .getByText(tr.org.shell.statuses.pending_review, { exact: true });

  const email = await registerAccount(page, 'company', { label: 'onay' });
  await signIn(page, email);
  const vkn = await applyForCompany(page, name);

  const panel = await test.step('sahip MFA ile girer, kayıt incelemede', async () => {
    await signInWithMfa(page, email);
    const orgId = await myOrgId(page, 'company', 'company_owner');
    const panel = orgPanelPaths('company', orgId).home;
    await page.goto(panel);
    await expect(pending).toBeVisible();
    return panel;
  });

  const admin = await openUser(browser);
  const adminMain = admin.getByRole('main');
  const orgs = tr.admin.orgs;
  const detail = orgs.detail;
  const status = adminMain.locator(`dt:text-is("${detail.status}") + dd`);

  await test.step('yönetici başvuruyu bulur ve inceler', async () => {
    await signInStaff(admin, DEMO.admin);
    await admin.goto(ADMIN_PATHS.orgs);
    await adminMain.getByRole('searchbox', { name: orgs.q, exact: true }).fill(name);
    await adminMain.getByRole('button', { name: orgs.searchSubmit, exact: true }).click();
    await adminMain.getByRole('link', { name, exact: true }).click();
    await expect(adminMain.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(status).toHaveText(tr.admin.orgStatuses.pending_review);
    await expect(
      adminMain.getByText(fmt(detail.company.vkn, { taxNo: vkn }), { exact: true }),
    ).toBeVisible();
    await expect(adminMain.getByText(tr.company.review.taxIdValid, { exact: true })).toBeVisible();
  });

  await test.step('yönetici doğrular, şirket etkinleşir', async () => {
    const actions = orgs.actions;
    await adminMain.getByRole('button', { name: actions.verify, exact: true }).click();
    await adminMain
      .getByRole('button', { name: actions.taxIdReview.approveSubmit, exact: true })
      .click();
    await expect(adminMain.getByText(actions.done.verified, { exact: true })).toBeVisible();
    await expect(status).toHaveText(tr.admin.orgStatuses.active);
  });

  await test.step('public sayfa açılır, sahibin uyarısı kalkar', async () => {
    await adminMain.getByRole('link', { name: detail.publicPage, exact: true }).click();
    await expect(adminMain.getByRole('heading', { level: 1, name })).toBeVisible();
    await page.goto(panel);
    // P2 ana sayfasının başlığı "Ana sayfa"; şirketin adı yan menüdeki kurum seçicide.
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(tr.org.nav.items.home);
    await expect(
      page.getByRole('button', {
        name: `${name} ${tr.org.kinds.company} ${tr.org.switcher.trigger}`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(pending).toBeHidden();
  });

  await admin.context().close();
});
