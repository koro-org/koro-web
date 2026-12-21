import { okData, toApiResponse } from './api/http';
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

/**
 * `Content-Disposition`'daki dosya adı: önce `filename*=UTF-8''…` (RFC 6266/5987), yoksa `filename="…"`. Yol
 * parçaları ve denetim karakterleri atılır (tarayıcı da atar; burada kendi `download` özniteliğimize girer). Yoksa
 * undefined.
 */
export function dispositionFilename(header: string | null | undefined): string | undefined {
  if (!header) return undefined;
  let name: string | undefined;
  const extended = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (extended?.[1]) {
    try {
      name = decodeURIComponent(extended[1].trim());
    } catch {
      name = undefined;
    }
  }
  name ??=
    /filename\s*=\s*"([^"]*)"/i.exec(header)?.[1] ?? /filename\s*=\s*([^;\s]+)/i.exec(header)?.[1];
  const clean = name
    ?.split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return clean || undefined;
}

/** Bellekteki dosyayı indirir (geçici `blob:` bağlantısı; sayfa değişmez, adres hemen bırakılır). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Go'nun doğrudan dosya döndüren ucunu (ör. `exportPipelineItems`: `text/csv`, `Content-Disposition: attachment`)
 * oturum çereziyle okuyup indirir. Yalnız aynı origin göreli yol (`apiClient` kuralı). 2xx dışı yanıt RFC 9457
 * gövdesiyle `ApiError` olur (422/429 çağıranın iletisine; `Retry-After` korunur). Dosya adı sunucudan; yoksa
 * `fallback`. Gövde hiçbir önbelleğe girmez (`no-store`), yalnız indirme anında bellekte.
 */
export async function downloadFile(
  path: string,
  fallback: string,
  save: (blob: Blob, filename: string) => void = saveBlob,
): Promise<void> {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error('downloadFile: yalnız aynı origin göreli yol kabul edilir');
  }
  const headers = new Headers({ 'X-Koro-Client': 'web' });
  if (typeof document !== 'undefined') {
    headers.set('Accept-Language', document.documentElement.lang || 'tr');
  }
  const response = await fetch(path, { ...NO_STORE, headers, credentials: 'same-origin' });
  if (!response.ok) await toApiResponse(response);
  const blob = await response.blob();
  save(blob, dispositionFilename(response.headers.get('Content-Disposition')) ?? fallback);
}
