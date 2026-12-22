import type { BrowserContext } from '@playwright/test';

import { baseURL } from '../playwright.config';

/**
 * Sitenin HTTPS'teki hâli (WEB-223): takımın sunucusu HTTP'dir, `__Host-` adları ve `Secure` ise yalnız HTTPS sayfada
 * üretimdeki gibi çalışır. Bu adrese giden istek tarayıcıda karşılanıp aynı sunucuya iletilir; çerezler tarayıcının
 * deposundan okunur ve oraya yazılır. `/api/v1/*` öteki testlerdeki gibi taklide gider. Tarayıcı yönlendirmenin ikinci
 * isteğini buraya sormaz: yönlendirme `request` ile sınanır.
 */
export const HTTPS_SITE = 'https://koro.test';

const HOP_HEADERS = ['content-encoding', 'content-length', 'transfer-encoding', 'connection'];

export async function openHttpsSite(context: BrowserContext): Promise<void> {
  await context.route(`${HTTPS_SITE}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/v1/')) return route.fallback();
    const cookies = await context.cookies(request.url());
    const response = await fetch(`${baseURL}${url.pathname}${url.search}`, {
      method: request.method(),
      headers: {
        ...request.headers(),
        cookie: cookies.map(({ name, value }) => `${name}=${value}`).join('; '),
      },
      redirect: 'manual',
    });
    const headers = Object.fromEntries(
      [...response.headers].filter(([name]) => !HOP_HEADERS.includes(name)),
    );
    const written = response.headers.getSetCookie();
    if (written.length > 0) headers['set-cookie'] = written.join('\n');
    return route.fulfill({
      status: response.status,
      headers,
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
}
