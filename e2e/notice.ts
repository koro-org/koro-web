import type { Locator } from '@playwright/test';

import { expect } from './test';

/** Uyarı kutusunda metnin altındaki boşluk üstündekiyle aynıdır (son paragrafın alt boşluğu eklenmez; WEB-224). */
export async function expectEvenPadding(notice: Locator) {
  const [top, bottom] = await notice.evaluate((box) => {
    const outer = box.getBoundingClientRect();
    const first = box.firstElementChild!.getBoundingClientRect();
    const last = box.lastElementChild!.getBoundingClientRect();
    return [first.top - outer.top, outer.bottom - last.bottom];
  });
  expect(Math.abs(top! - bottom!)).toBeLessThanOrEqual(1);
}
