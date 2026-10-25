/**
 * Next sunucusu açılırken bir kez, istekler işlenmeden önce çalışır (Next `instrumentation.register`).
 * Yalnız Node çalışma zamanında: `*_FILE` sırlarını Next'in okuyacağı yere koyar, `KORO_STORAGE_ORIGIN`'i doğrular
 * (geçersizse açılış durur; proxy aynı değeri CSP'ye koyar), üretimde `KORO_API_WEB_KEY` yoksa uyarır (BE-119) ve
 * kesintisiz kapanışı kurar (`src/lib/shutdown.ts`).
 * `NEXT_RUNTIME` denetimi Next'in belgelediği kalıp: Node modülleri Edge paketine girmez.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { applyProcessSecretFiles, shutdownDelaySeconds, webKeyStartupWarning } =
    await import('./lib/env');
  const { installGracefulShutdown } = await import('./lib/shutdown');
  const { parseStorageOrigin } = await import('./lib/security/csp');
  applyProcessSecretFiles();
  const webKeyWarning = webKeyStartupWarning();
  if (webKeyWarning) console.warn(webKeyWarning);
  parseStorageOrigin(process.env.KORO_STORAGE_ORIGIN, {
    dev: process.env.NODE_ENV === 'development',
  });
  installGracefulShutdown({ delayMs: shutdownDelaySeconds() * 1000 });
}
