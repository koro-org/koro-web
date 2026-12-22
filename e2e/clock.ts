/**
 * Uçtan uca testlerin "şimdi"si (WEB-216). Next sunucusu, tarayıcı ve API taklidinin verisi gerçek günü değil bu anı
 * görür: sahte verideki sabit bir tarih (ör. "yaklaşan etkinlik") gün geçince eskimez, takım her gün aynı sonucu verir.
 * - Sunucular: `node --import ./e2e/clock-preload.mjs` (`playwright.config.ts`).
 * - Tarayıcı: `e2e/test.ts` `context`.
 * - Test ve sahte veri: `E2E_NOW`. `Date.now()` ve `new Date()` burada gerçek günü verir, ESLint engeller.
 *
 * Saat bu andan başlayıp işler (geri sayımlar yürür); yalnız metin sığma ölçümünde durur (WEB-206). Başka bir günü
 * denemek için `E2E_NOW=2027-03-01T09:00:00Z npm run e2e`: sahte veri ileri gitmez, bazı testler düşebilir.
 */
export const E2E_NOW = process.env.E2E_NOW ?? '2026-12-23T11:48:00Z';

/** Gerçek saatten fark (ms). Koşucuda bir kez hesaplanır; işçiler ve sunucular ortamdan aynı değeri alır. */
export const CLOCK_OFFSET = Number(
  (process.env.E2E_CLOCK_OFFSET ??= String(Date.parse(E2E_NOW) - Date.now())),
);

/**
 * `new Date()` ve `Date.now()` verilen saati söyler; zamanlayıcılar ve `performance.now()` değişmez. Tarayıcıya da
 * gönderilir (`addInitScript`): dışarıdan hiçbir şey kullanmaz.
 */
export function setClock({ offset, frozenAt }: { offset?: number; frozenAt?: number }): void {
  const real = Date;
  const realNow = real.now.bind(real);
  const now = () => frozenAt ?? realNow() + (offset ?? 0);
  real.now = now;
  // Alt sınıf değil vekil: `instanceof`, `Date()` çağrısı ve yerleşik kodun ürettiği tarihler aynı kalır.
  globalThis.Date = new Proxy(real, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length > 0 ? args : [now()], newTarget),
    apply: (target) => new target(now()).toString(),
  });
}
