import { SECURITY_TXT_PATH, SECURITY_TXT_TTL_DAYS } from '@/lib/security-txt';

import { E2E_NOW } from './clock';
import { expect, test } from './test';

/**
 * WEB-216: takım her gün aynı "şimdi"yi görür. Sunucu ya da tarayıcı gerçek saate dönerse sahte verideki sabit tarihler
 * gün geçince eskir; bu test onu birkaç gün içinde yakalar.
 */
const NOW = Date.parse(E2E_NOW);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

test('Next sunucusu ve tarayıcı takımın saatinde', async ({ page, request }) => {
  // `Expires`, istek gününün başından sabit gün sonrası.
  const text = await (await request.get(SECURITY_TXT_PATH)).text();
  const expires = Date.parse(/^Expires: (.+)$/m.exec(text)![1]!);
  const serverDay = expires - SECURITY_TXT_TTL_DAYS * DAY;
  expect(Math.abs(serverDay - NOW), `sunucu: ${text}`).toBeLessThan(DAY + HOUR);

  await page.goto('/giris');
  /* eslint-disable no-restricted-syntax -- sayfanın kendi saati okunur */
  const [now, constructed, asString] = await page.evaluate(() => [
    Date.now(),
    new Date().getTime(),
    Date.parse(Date()),
  ]);
  for (const value of [now, constructed, asString]) {
    expect(Math.abs(value! - NOW), 'tarayıcı').toBeLessThan(HOUR);
  }
  // Saat işler: geri sayımlar yürür.
  await expect.poll(() => page.evaluate(() => Date.now())).toBeGreaterThan(now!);
  /* eslint-enable no-restricted-syntax */
});
