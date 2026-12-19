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
  const confirm = { name: tr.company.insights.teslim.eylem, exact: true };
  const buttons = page.getByRole('button', confirm);
  await expect(buttons).toHaveCount(2);
  const home = await loadedMain(page);
  await expect(buttons.first()).toBeDisabled();
  await expect(buttons.last()).toBeDisabled();
  await expect(home.getByRole('link', confirm)).toHaveCount(0);
  await expect(
    home.getByRole('link', { name: tr.company.insights.olcum.eylem.siparisler, exact: true }),
  ).toHaveCount(2);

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
    await expect(main.locator('form,table,a')).toHaveCount(0);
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
