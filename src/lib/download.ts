import { okData } from './api/http';
import { hardNavigate } from './hard-navigate';

/**
 * Go'nun verdiği kısa ömürlü imzalı indirme adresini (≤ 5 dk; `Content-Disposition: attachment`) açar. Adres
 * istek anında alınır, hiçbir önbelleğe (sorgu önbelleği, HTTP önbelleği: `no-store`) ve URL çubuğuna girmez;
 * tarayıcı dosyayı indirir, sayfa değişmez. Yalnız http(s) adresi açılır (`javascript:` vb. reddedilir).
 *
 * Kullanım: `openSignedDownload(() => downloadMyCv(cvId, NO_STORE))`.
 */
export const NO_STORE = { cache: 'no-store' } as const satisfies RequestInit;

export function isDownloadUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function openSignedDownload(
  request: () => Promise<{ status: number; data: unknown }>,
  navigate: (url: string) => void = hardNavigate,
): Promise<void> {
  const { url } = okData(await request()) as { url?: unknown };
  if (typeof url !== 'string' || !isDownloadUrl(url)) throw new Error('download: geçersiz adres');
  navigate(url);
}
