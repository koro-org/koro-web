/**
 * Next sunucusu açılırken bir kez, istekler işlenmeden önce çalışır (Next `instrumentation.register`).
 * Yalnız Node çalışma zamanında: `*_FILE` sırlarını Next'in okuyacağı yere koyar, `KORO_STORAGE_ORIGIN` ve
 * `KORO_PUBLIC_MEDIA_ORIGIN`'i doğrular (geçersizse açılış durur; proxy aynı değerleri CSP'ye koyar), üretimde eksik
 * isteğe bağlı değişkenler için uyarır (`startupWarnings`: BE-119 web anahtarı, BE-120 public medya) ve kesintisiz
 * kapanışı kurar (`src/lib/shutdown.ts`).
 * `NEXT_RUNTIME` denetimi Next'in belgelediği kalıp: Node modülleri Edge paketine girmez.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { applyProcessSecretFiles, shutdownDelaySeconds, startupWarnings } =
    await import('./lib/env');
  const { installGracefulShutdown } = await import('./lib/shutdown');
  const { parsePublicMediaOrigin, parseStorageOrigin } = await import('./lib/security/csp');
  applyProcessSecretFiles();
  for (const warning of startupWarnings()) console.warn(warning);
  const dev = process.env.NODE_ENV === 'development';
  parseStorageOrigin(process.env.KORO_STORAGE_ORIGIN, { dev });
  parsePublicMediaOrigin(process.env.KORO_PUBLIC_MEDIA_ORIGIN, { dev });
  installGracefulShutdown({ delayMs: shutdownDelaySeconds() * 1000 });
}
