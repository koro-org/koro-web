/**
 * Next sunucusu açılırken bir kez, istekler işlenmeden önce çalışır (Next `instrumentation.register`).
 * Yalnız Node çalışma zamanında: `*_FILE` sırlarını Next'in okuyacağı yere koyar ve kesintisiz kapanışı kurar
 * (`src/lib/shutdown.ts`). `NEXT_RUNTIME` denetimi Next'in belgelediği kalıp: Node modülleri Edge paketine girmez.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { applyProcessSecretFiles, shutdownDelaySeconds } = await import('./lib/env');
  const { installGracefulShutdown } = await import('./lib/shutdown');
  applyProcessSecretFiles();
  installGracefulShutdown({ delayMs: shutdownDelaySeconds() * 1000 });
}
