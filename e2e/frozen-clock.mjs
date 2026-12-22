/**
 * Saati durdurur (WEB-206): `node --import ./e2e/frozen-clock.mjs`. `E2E_FROZEN_NOW` (ISO an) verilirse `new Date()` ve
 * `Date.now()` hep o anı söyler; zamanlayıcılar ve `performance.now()` işler. `text-fit.spec.ts`'in Next sunucusu ve API
 * taklidi bununla açılır: ekrandaki tarihler koşunun gününe ve saatine göre değişmez.
 */
const now = Date.parse(process.env.E2E_FROZEN_NOW ?? '');
if (!Number.isNaN(now)) {
  // Alt sınıf değil vekil: `instanceof`, `Date()` çağrısı ve yerleşik kodun ürettiği tarihler aynı kalır.
  globalThis.Date = new Proxy(Date, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length > 0 ? args : [now], newTarget),
    apply: (target) => new target(now).toString(),
    get: (target, key, receiver) =>
      key === 'now' ? () => now : Reflect.get(target, key, receiver),
  });
}
