import { expect, test as base } from '@playwright/test';

/**
 * Ortak test kalıbı (WEB-055): ana sayfada CSP ihlali olmamalı (WEB-051 kuralı gerçek backend'le de; `e2e/test.ts`
 * ile aynı denetim). API taklidi yok: tarayıcı kenar vekiline, o da Go'ya gider.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    await use(page);
    expect([...new Set(violations)], `${page.url()}: CSP ihlali`).toEqual([]);
  },
});

export { expect };
