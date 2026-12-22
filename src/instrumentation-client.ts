import { holdHistoryDuringTakeover } from './lib/screen-takeover';

/**
 * Hidrasyondan önce, sayfanın kendi modüllerinden önce çalışır (Next `instrumentation-client`).
 *
 * zod, nesne şemasını `new Function` ile derleyip hızlandırabiliyor mu diye bir kez dener. CSP'miz `unsafe-eval` vermez:
 * deneme yakalanır ama tarayıcı yine de `securitypolicyviolation` yazar. `jitless` denemeyi atlatır; tarayıcıda bedeli
 * yok, çünkü deneme zaten başarısız olup aynı yorumlanan yola düşüyordu. Sunucuda (Node) ayarlanmaz: orada derleme
 * çalışır ve hızlıdır.
 *
 * Ayar `z.config` ile değil, zod'un yüklenince okuduğu genel nesneyle verilir: `z.config` zod'un çekirdeğini (gzip ~5 KB)
 * zod kullanmayan genel sayfalara da indirirdi. Adı zod'un sürümü değiştirirse `instrumentation-client.test.ts` düşer.
 */
const scope = globalThis as { __zod_globalConfig?: { jitless?: boolean } };
(scope.__zod_globalConfig ??= {}).jitless = true;

// Next'in `popstate` dinleyicisinden önce (WEB-223).
if (typeof window !== 'undefined') holdHistoryDuringTakeover();
