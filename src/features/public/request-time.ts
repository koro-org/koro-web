import 'server-only';

import { connection } from 'next/server';

/**
 * İstek anı (sunucu): "Bugün" rozeti, "Bu hafta" aralığı, geçmiş etkinlik sınırı. Önce `connection()`: sayfa istek
 * anında çizilir (cacheComponents ön çiziminde saat okunmaz); önbellekli yükleyicilere yalnız gün (`dayKey`) geçer.
 */
export async function requestNow(): Promise<number> {
  await connection();
  return Date.now();
}
