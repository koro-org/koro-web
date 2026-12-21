import type { OrderCardDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json' with { type: 'json' };

import {
  COMPANY_ID,
  DPO_SESSION_VALUE,
  PENDING_COMPANY_ID,
  PENDING_COMPANY_NAME,
  RECORD_ID,
} from './fixtures';
import { expect, loadedMain, test } from './test';

test.use({ signedIn: true });

const { orgs, finance, privacy } = tr.admin;

test('bekleyen kuruluşlara dönüşte satırı korur, doğrudan açılışta bütün kuruluşlara döner', async ({
  page,
}) => {
  const list = '/admin/kuruluslar?durum=pending_review';
  const detail = '/admin/kuruluslar/' + PENDING_COMPANY_ID;
  await page.goto(list);
  const main = await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(tr.admin.nav.items.orgs);
  await expect(main.getByRole('combobox', { name: orgs.kindFilter })).toHaveValue('');
  await expect(main.getByRole('combobox', { name: orgs.statusFilter })).toHaveValue(
    'pending_review',
  );
  await expect(main.getByRole('combobox', { name: orgs.taxIdReviewFilter })).toHaveValue('');
  await expect(main.getByRole('status')).toHaveText('1 sonuç');
  const row = main.getByRole('link', { name: PENDING_COMPANY_NAME });
  await expect(row).toBeInViewport();
  await expect(row).toHaveAccessibleDescription(orgs.review);
  await row.click();
  await expect(page).toHaveURL(detail);
  const back = page.getByRole('link', { name: orgs.detail.backPending });
  await expect(back).toHaveAttribute('href', list);
  await back.click();
  await expect(page).toHaveURL(list);
  await expect(row).toBeFocused();
  await main.getByRole('link', { name: orgs.clear }).click();
  await expect(page).toHaveURL('/admin/kuruluslar');
  await expect(main.getByRole('search', { name: orgs.searchLabel })).toHaveCount(1);
  await expect(main.getByRole('combobox', { name: orgs.statusFilter })).toHaveValue('');

  await page.goto(detail);
  const direct = await loadedMain(page);
  await expect(direct.getByRole('link', { name: orgs.detail.back })).toHaveAttribute(
    'href',
    '/admin/kuruluslar',
  );
});

for (const [list, open, back] of [
  [
    '/admin/kvkk/basvurular?durum=awaiting_second_approval&tur=rectification',
    privacy.dsr.newLink,
    privacy.dsr.create.back,
  ],
  ['/admin/kvkk/ihlaller?durum=open', privacy.breaches.newLink, privacy.breaches.back],
] as const) {
  test(`KVKK formu, süzgeçler ve odak · ${open}`, async ({ page, context }) => {
    await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${DPO_SESSION_VALUE}` });
    await page.goto(list);
    const main = await loadedMain(page);
    await page.waitForLoadState('networkidle');
    const action = main.getByRole('link', { name: open });
    await action.click();
    const returnLink = page.getByRole('link', { name: back, exact: true });
    await expect(returnLink).toHaveAttribute('href', list);
    await page.goBack();
    await expect(page).toHaveURL(list);
    await expect(action).toBeFocused();
    await page.goForward();
    await returnLink.click();
    await expect(page).toHaveURL(list);
    await expect(action).toBeFocused();
  });
}

test('sipariş aramasının ikinci sayfası, kaydırma konumu ve odağı korunur', async ({ page }) => {
  const list = '/admin/finans/siparisler?durum=awaiting_payment&kurulus=' + COMPANY_ID;
  const detail = '/admin/finans/siparisler/' + RECORD_ID;
  const code = 'OZEL-ARAMA-32';
  const order: OrderCardDTO = {
    order_id: COMPANY_ID,
    org_id: COMPANY_ID,
    order_no: 'KORO-1',
    buyer_title: 'Örnek',
    currency: 'TRY',
    model_code: 'A',
    paid_amount: 0,
    payable_amount: 100,
    placed_at: '2026-12-01T12:00:00Z',
    expires_at: '2026-12-08T12:00:00Z',
    status: 'awaiting_payment',
  };
  const cursors: (string | null)[] = [];
  await page.route('**/api/v1/admin/orders?*', async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    cursors.push(cursor);
    return route.fulfill({
      json: cursor
        ? { items: [{ ...order, order_id: RECORD_ID, order_no: 'KORO-2' }] }
        : { items: [order], next_cursor: 'DEVAM-32' },
    });
  });

  await page.goto(list);
  const main = await loadedMain(page);
  const lookup = finance.orders.lookup;
  const field = main.getByRole('textbox', { name: lookup.orderNo });
  await field.fill(code);
  await main.getByRole('button', { name: lookup.submit, exact: true }).click();
  const results = main.getByRole('region', { name: lookup.results });
  await results.getByRole('button', { name: tr.forms.loadMore }).click();
  const row = results.getByRole('link', { name: 'KORO-2' });
  await row.focus();
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(0);
  await row.press('Enter');
  await expect(page).toHaveURL(detail);
  const back = page.getByRole('link', { name: finance.orders.back });
  await expect(back).toHaveAttribute('href', list);
  const stored = await page.evaluate(() =>
    JSON.stringify([window.history.state, window.localStorage, window.sessionStorage]),
  );
  expect(stored).not.toContain(code);
  expect(stored).not.toContain('DEVAM-32');
  await back.click();
  await expect(page).toHaveURL(list);
  await expect(row).toBeFocused();
  await expect(field).toHaveValue(code);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
  expect(cursors).toEqual([null, 'DEVAM-32']);
});
