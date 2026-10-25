import 'server-only';

import { ApiError, publicFetch } from '@/lib/api/server';

/**
 * Public (cookie'siz) okuma: gövdeyi döndürür; "yok" sayılan durumlarda `null`. Diğer hatalar (5xx, ağ) fırlar:
 * hata "use cache"e girmez, sayfa hata sınırına düşer. Varsayılan "yok" = 404; liste uçlarında geçersiz imleç
 * (400/422) de "yok"tur.
 */
export async function fetchPublic<T>(
  path: string,
  { missing = [404] }: { missing?: readonly number[] } = {},
): Promise<T | null> {
  try {
    const res = await publicFetch<{ data: T }>(path);
    return res.data;
  } catch (err) {
    if (err instanceof ApiError && missing.includes(err.status)) return null;
    throw err;
  }
}

export const LIST_MISSING = [400, 404, 422] as const;
