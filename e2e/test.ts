import { expect, type Locator, type Page, test as base } from '@playwright/test';

import { CLOCK_OFFSET, setClock } from './clock';
import { MOCK_API_PORT } from './global-setup';

/**
 * Sahte oturum cookie'si (`signedIn`). Chromium `setExtraHTTPHeaders` ile eklenen `Cookie` başlığını yönlendirme
 * izlenirken **göndermez** (WEB-061 CI trace'i: 307'den sonraki istek cookie'siz → proxy girişe yollar). Gerçek
 * tarayıcıda cookie depodadır ve aynı origin yönlendirmede gider; yönlendirme zinciri testleri adımları `request` ile
 * bu başlıkla tek tek izler (`e2e/app-links.spec.ts`).
 */
export const SESSION = '__Host-koro_session=e2e-oturum';

/**
 * Platform rolü olmayan okurun sahte oturumu (WEB-065): taklit `getMe` bu değerde `platform_roles: []` döndürür
 * (`e2e/fixtures.ts` `PLAIN_SESSION_VALUE`); üyelikler aynı. `request` zinciriyle ya da yönlendirmesiz sayfada (WEB-207) kullanılır.
 */
export const PLAIN_SESSION = '__Host-koro_session=e2e-rolsuz';

/**
 * Ortak test kalıbı (WEB-048c): tarayıcının aynı origin `/api/v1/*` istekleri API taklidine yönlenir (üretim
 * sunucusunda Next bu yolu Go'ya vekillemez; üretimde Traefik yapar). `signedIn` → her isteğe sahte oturum cookie'si:
 * proxy'nin iyimser yönlendirmesi geçer, Next cookie'yi taklide iletir; değer anlamsızdır (taklit oturum doğrulamaz).
 */
/** Tarayıcı isteğinden taklide aktarılan başlıklar (içerik türü dışında). */
const FORWARDED_HEADERS = ['if-match', 'idempotency-key'] as const;

export const test = base.extend<{ signedIn: boolean; apiPort: number }>({
  signedIn: [false, { option: true }],
  // Tarayıcı isteklerinin gittiği taklit; sayfanın sunucusuyla aynı veriyi vermeli (WEB-206 uzun adlar).
  apiPort: [MOCK_API_PORT, { option: true }],
  // CSP ihlali (WEB-051): üretim derlemesinde nonce'suz satır içi betik/stil olmamalı (`unsafe-inline` yok). Tarayıcı
  // ihlali konsola yazar; her test sonunda boş olmalı. (`next dev`'in araç çubuğu nonce'suz stil ekler: yalnız dev.)
  // Kaynak (WEB-122): konsol iletisi yalnız yönergeyi ve özeti söyler; `securitypolicyviolation` olayından yönerge
  // (`style-src-attr` / `-elem`), kaynak satırı ve engellenen öğenin açılış etiketi de iletiye eklenir.
  page: async ({ page }, use) => {
    const violations: string[] = [];
    const details: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    await page.exposeFunction('__koroCspViolation', (detail: string) => details.push(detail));
    await page.addInitScript(() => {
      document.addEventListener(
        'securitypolicyviolation',
        (event) => {
          const target = event.target;
          const element =
            target instanceof Element
              ? (target.cloneNode(false) as Element).outerHTML.slice(0, 200)
              : String((target as Node | null)?.nodeName);
          (window as unknown as { __koroCspViolation(detail: string): void }).__koroCspViolation(
            JSON.stringify({
              directive: event.effectiveDirective,
              blocked: event.blockedURI,
              source: `${event.sourceFile}:${event.lineNumber}:${event.columnNumber}`,
              sample: event.sample,
              element,
            }),
          );
        },
        true,
      );
    });
    await use(page);
    // Olay da sayılır: kitaplığın yakaladığı `eval` denemesi konsola düşmez, Lighthouse'a ve ihlal raporuna düşer
    // (WEB-213: zod, `src/instrumentation-client.ts`).
    expect([...new Set([...violations, ...details])], `${page.url()}: CSP ihlali`).toEqual([]);
  },
  context: async ({ context, signedIn, apiPort }, use) => {
    // Sayfanın saati sunucununkiyle aynı (WEB-216).
    await context.addInitScript(setClock, { offset: CLOCK_OFFSET });
    // `__Host-` önekli Secure cookie http'de depoya yazılamaz, `route.continue` da Cookie başlığını değiştiremez;
    // Chromium ek başlığı her isteğe ekler.
    if (signedIn) await context.setExtraHTTPHeaders({ cookie: SESSION });
    await context.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const response = await fetch(`http://127.0.0.1:${apiPort}${url.pathname}${url.search}`, {
        method: request.method(),
        // Sürüm ve yineleme başlıkları da taklide gider (WEB-187: PATCH `If-Match`, `Idempotency-Key`).
        headers: {
          'content-type': request.headers()['content-type'] ?? 'application/json',
          ...Object.fromEntries(
            FORWARDED_HEADERS.flatMap((name) => {
              const value = request.headers()[name];
              return value ? [[name, value]] : [];
            }),
          ),
        },
        body: ['GET', 'HEAD'].includes(request.method())
          ? undefined
          : (request.postData() ?? undefined),
      });
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    // Konuşma sinyali (BE-162b): Go yok, Next de WebSocket'i vekillemez. Bağlantı sunucuya gitmeden açık tutulur
    // (sinyal yok: yoklama yedeği de çalışmaz, ekran sunucudan geldiği gibi kalır). Sinyal gönderen test kendi
    // `page.routeWebSocket` taklidini kurar (sayfa yolu bağlamınkinden önce gelir).
    await context.routeWebSocket(/\/api\/v1\/.*conversations\/live$/, () => {});
    await use(context);
  },
});

/**
 * Doğrudan açılan sayfanın (`page.goto`) yüklenmiş içeriği (WEB-139). Sunucu önce `loading.tsx`'i (`<main aria-busy>`)
 * akıtır, içeriğin `main`'i gizli gelir ve betikle yerine konur: o arada DOM'da iki `main#main` vardır. Seçici yalnız
 * içeriği hedefler (yükleniyor görünümü "açıldı" sayılmaz); yer değişince sayfada tek `main` kalmalı.
 */
export async function loadedMain(page: Page): Promise<Locator> {
  const main = page.locator('main#main:not([aria-busy="true"])');
  await expect(main).toBeVisible();
  await expect(page.locator('main#main'), 'sayfada tek <main id="main">').toHaveCount(1);
  return main;
}

export { expect };
