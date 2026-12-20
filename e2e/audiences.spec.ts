import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, loadedMain, test } from './test';

for (const [prefix, messages] of [
  ['', tr],
  ['/en', en],
] as const) {
  const { title, primary, secondary } = messages.audiences.university;

  test(`${title} — yalnız üniversite listesi dil öneki alır`, async ({ page }) => {
    await page.goto(`${prefix}/universiteler-icin`);
    const main = await loadedMain(page);
    await expect(main.getByRole('link', { name: primary, exact: true })).toHaveAttribute(
      'href',
      'mailto:universiteler@koro.example',
    );
    await expect(main.getByRole('link', { name: secondary, exact: true })).toHaveAttribute(
      'href',
      `${prefix}/universiteler`,
    );
  });
}
