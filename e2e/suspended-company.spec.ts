import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID, SHOTS_SESSION_VALUE, SUSPENDED_COMPANY_SESSION_VALUE } from './fixtures';
import { expect, loadedMain, test } from './test';

const company = `/sirket/${COMPANY_ID}`;
const nav = tr.org.nav;
const suspended = (label: string) => nav.suspended.replace('{label}', label);

test.use({ viewport: { width: 1280, height: 800 } });

test('askıdaki şirket siparişleri okuyabilir, teslimleri onaylayamaz ve öğrenci sayfaları açıklamaya açılır', async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({
    cookie: `__Host-koro_session=${SUSPENDED_COMPANY_SESSION_VALUE}`,
  });
  await page.goto(company);
  const home = await loadedMain(page);
  await expect(
    home.getByRole('region', { name: tr.company.home.sayilar.baslik, exact: true }),
  ).toBeVisible();
  // Bekleyenler üst çubukta (WEB-167): onay bekleyen teslimler listesi açık, onay düğmesi sipariş ayrıntısında kapalı.
  await page.getByRole('button', { name: /^Bekleyenler/ }).click();
  await expect(
    page
      .getByRole('dialog', { name: tr.company.pending.title, exact: true })
      .getByRole('link', { name: 'Teslimi onaylanacak 3 kalem', exact: true }),
  ).toHaveAttribute('href', `${company}/siparisler?teslim=marked`);
  await page.keyboard.press('Escape');

  const menu = page.getByRole('navigation', { name: tr.panel.nav, exact: true });
  await expect(menu.getByRole('link', { name: nav.items.sponsorship, exact: true })).toBeVisible();
  await expect(
    menu.getByRole('link', { name: suspended(nav.items.messages), exact: true }),
  ).toBeVisible();
  await menu.getByRole('link', { name: suspended(nav.items.discovery), exact: true }).click();
  const notice = tr.org.forbidden.studentDataSuspended;
  await expect(page.getByText(notice, { exact: true })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: suspended(nav.items.discovery), exact: true });
  for (const label of [nav.tabs.discovery, nav.tabs.students, nav.tabs.contactRequests]) {
    await expect(tabs.getByRole('link', { name: suspended(label), exact: true })).toBeVisible();
  }
  for (const path of ['kesif/erisim-verenler', 'kesif/iletisim-talepleri', 'konusmalar']) {
    await page.goto(`${company}/${path}`);
    const main = await loadedMain(page);
    await expect(main.getByText(notice, { exact: true })).toBeVisible();
    // Sekme şeridi yerinde (WEB-193); öğrenci verisi, arama ya da sonraki adım yok.
    await expect(main.locator('form,table,a:not([data-slot="link-tabs"] a)')).toHaveCount(0);
  }
});

test('sipariş ayrıntısı açık kalır ve teslim onayı yalnız askıda devre dışı görünür', async ({
  page,
  context,
}) => {
  for (const [value, disabled] of [
    [SUSPENDED_COMPANY_SESSION_VALUE, true],
    [SHOTS_SESSION_VALUE, false],
  ] as const) {
    await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${value}` });
    await page.goto(`${company}/siparisler/${COMPANY_ID}`);
    const main = await loadedMain(page);
    const confirm = main.getByRole('button', {
      name: tr.purchases.order.dialogs.confirm,
      exact: true,
    });
    await expect(confirm).toBeVisible();
    if (disabled) await expect(confirm).toBeDisabled();
    else await expect(confirm).toBeEnabled();
  }
});
