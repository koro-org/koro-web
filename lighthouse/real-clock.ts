/**
 * Lighthouse gerçek saatle koşar (WEB-216): ölçümü yapan Chrome'u Playwright açmaz, saati değiştirilemez. Sahte veri ve
 * sunucu da bugüne alınır; yoksa sunucunun "bugün"ü tarayıcınınkinden ayrılır, sayfa tarayıcıda farklı çizilir.
 * `e2e/clock.ts`'ten önce içe aktarılır.
 */
process.env.E2E_NOW ??= new Date().toISOString();
