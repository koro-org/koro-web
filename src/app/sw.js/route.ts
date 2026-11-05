import { connection } from 'next/server';

import { pwaShell } from '@/features/pwa/server';
import { SERVICE_WORKER_CSP } from '@/features/pwa/sw-source';
import { serverEnv } from '@/lib/env';

/**
 * Service worker betiği (WEB-057; kaynak `features/pwa/sw-source.ts`). Kapsam `/` olsun diye kökte. İstek anında
 * verilir: `KORO_SERVICE_WORKER=off` acil kapatma anahtarı yeni imaj istemeden 404'e çevirir (sayfalar da kaydı
 * siler) ve başlıklar Next'in önceden çizilmiş yanıt önbelleğine takılmaz. Tarayıcı güncelleme denetiminde HTTP
 * önbelleğini atlar (`updateViaCache: 'none'` + `no-cache`). Betiğin CSP'si: yalnız aynı origin (önbellek ve gezinme
 * istekleri), betik içe aktarımı yok.
 */
export async function GET(): Promise<Response> {
  await connection();
  if (!serverEnv().KORO_SERVICE_WORKER) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const shell = await pwaShell();
  return new Response(shell.serviceWorker, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Content-Security-Policy': SERVICE_WORKER_CSP,
    },
  });
}
