import { randomUUID } from 'node:crypto';

import type { Page } from '@playwright/test';

import { MOCK_API_PORT } from './global-setup';
import { expect } from './test';

/**
 * Sayfa açılırken kayma ölçümü (WEB-211, WEB-214). Bütün `layout-shift` kayıtları toplanır; tarayıcının "yeni girdi"
 * işareti (`hadRecentInput`) dikkate alınmaz: testte girdi yoktur, işaret görünüm boyutunun ayarlanmasından gelir.
 */
type Shift = PerformanceEntry & {
  value: number;
  sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[];
};
type Probe = Window & { __kayma: { value: number; sources: string[] }[] };

/** Sayfa açılmadan önce çağrılır. */
export async function recordShifts(page: Page) {
  await page.addInitScript(() => {
    const probe = window as unknown as Probe;
    probe.__kayma = [];
    new PerformanceObserver((list) => {
      for (const { value, sources } of list.getEntries() as Shift[]) {
        probe.__kayma.push({
          value,
          sources: sources.map(
            ({ node, previousRect: from, currentRect: to }) =>
              `${node?.nodeName} "${node?.textContent?.trim().slice(0, 30)}": ${from.left},${from.top}+${from.height} → ${to.left},${to.top}+${to.height}`,
          ),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

/** Son yerleşimin çizilip kayma kaydının teslim edilmesi: iki kare. */
export const painted = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve))),
      ),
  );

/** İlk boyama ve yazı tipi bitti: bundan sonra yer değiştiren öğe kaymadır. */
export async function firstPaint(page: Page) {
  await page.waitForFunction(
    () => performance.getEntriesByName('first-contentful-paint').length > 0,
  );
  await page.evaluate(() => document.fonts.ready);
  await painted(page);
}

/** Açılışın toplam kayması; hatada kayan öğeler yazılır. */
export async function expectNoShift(page: Page, limit = 0.05) {
  await painted(page);
  const shifts = await page.evaluate(() => (window as unknown as Probe).__kayma);
  const total = shifts.reduce((sum, { value }) => sum + value, 0);
  expect(total, JSON.stringify(shifts, null, 1)).toBeLessThan(limit);
}

/**
 * Yarış zamana bırakılmaz: adresinde ya da çerezinde `key` geçen `api` isteğinin Go yanıtı `run` bitene dek bekler
 * (`e2e/mock-api.ts` `hold`). Anahtar verilebilir: adresinde kendi kimliği geçen sayfada o kimlik.
 */
export async function whileHeld(
  page: Page,
  api: string,
  run: (key: string) => Promise<void>,
  key = `bekle-${randomUUID()}`,
): Promise<void> {
  const hold = `http://127.0.0.1:${MOCK_API_PORT}/__fixtures/hold/${key}`;
  expect((await page.request.put(`${hold}?path=${api}`)).status()).toBe(204);
  try {
    await run(key);
  } finally {
    await page.request.delete(hold);
  }
}
