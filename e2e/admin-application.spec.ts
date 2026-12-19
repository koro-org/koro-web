import AxeBuilder from '@axe-core/playwright';

import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json' with { type: 'json' };

import { PENDING_COMPANY_ID, PENDING_COMPANY_NAME } from './fixtures';
import { expect, loadedMain, test } from './test';

test.use({ signedIn: true });

const actions = tr.admin.orgs.actions;
const path = ADMIN_PATHS.org(PENDING_COMPANY_ID);

for (const [width, height, colorScheme] of [
  [360, 740, 'dark'],
  [390, 844, 'light'],
  [1440, 900, 'light'],
] as const) {
  test(`başvuru seçenekleri ve sonuçları ilk ekranda, ${width}×${height} ${colorScheme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.goto(path);
    const main = await loadedMain(page);
    await expect(main.getByRole('heading', { level: 1, name: PENDING_COMPANY_NAME })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const decision = main.getByRole('region', { name: actions.decisionTitle });
    const approve = decision.getByRole('button', { name: actions.verify, exact: true });
    const reject = decision.getByRole('button', { name: actions.reject, exact: true });
    await expect(approve).toHaveAccessibleDescription(actions.verifyEffect);
    await expect(reject).toHaveAccessibleDescription(
      `${actions.rejectPermanent} ${actions.rejectEffect}`,
    );
    await expect(decision).toBeInViewport({ ratio: 1 });
    await expect(main.getByText(tr.company.review.taxIdValid)).toBeVisible();
    await expect(main.getByText(tr.company.review.domainVerified)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const { violations } = await new AxeBuilder({ page })
      .include('main#main')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.filter(({ impact }) => impact !== 'minor')).toEqual([]);

    const cancel = decision.getByRole('button', { name: actions.cancelDecision });
    await approve.press('Enter');
    await expect(reject).toBeDisabled();
    await cancel.press('Enter');
    await expect(approve).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(reject).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(approve).toBeDisabled();
    const ack = decision.getByRole('checkbox', { name: actions.closeAck });
    await expect(ack).toHaveAccessibleDescription(actions.closeWarning);
    const reason = decision.getByLabel(tr.org.danger.closeReason);
    await expect(reason).toHaveCount(0);
    await ack.check();
    await expect(reason).toHaveAccessibleDescription(actions.rejectReasonHint);
    await expect(decision.getByLabel(tr.security.reauth.totpCode)).toBeVisible();
    await cancel.click();
    await expect(reject).toBeFocused();
    await expect(reason).toHaveCount(0);

    const moderate = main.getByRole('button', { name: tr.admin.moderation.org.submit });
    await expect(moderate).toBeHidden();
    await main.getByText(actions.moderateTitle, { exact: true }).click();
    await expect(moderate).toBeVisible();
    await expect(decision.getByRole('radio')).toHaveCount(0);
  });
}
