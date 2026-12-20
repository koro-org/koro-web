import type { SearchParams } from './list-filters';

/**
 * "Daha fazla göster" (koro-design S1 `koro-daha`, WEB-112): liste ilk sayfayla açılır, düğme sonraki sayfayı
 * **altına ekler**. Durum adreste (`?sayfa=3` = ilk üç sayfa), JS'siz çalışır; sunucu Go'nun imleçli sayfalarını sırayla
 * okur (her sayfa kendi önbellek anahtarıyla). Sayfa sayısı sınırlı: sınırdan sonra düğme imleçli sayfaya (`?sonraki=`)
 * geçer, liste yine sonuna kadar gezilir. Sayfa sayısı kişisel veri değildir.
 */
export const MORE_PARAM = 'sayfa';
export const MAX_PAGES = 10;

/** Adresteki sayfa sayısı: 1..`MAX_PAGES`; geçersiz değer 1. */
export function readPageCount(search: SearchParams): number {
  const raw = search[MORE_PARAM];
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, MAX_PAGES) : 1;
}

export type ListPage<T> = { items: T[]; nextCursor?: string };

/**
 * İlk `count` sayfayı sırayla okur. İlk sayfa "yok" ise (`null`; geçersiz imleç) `null`; sonraki sayfalardan biri yoksa
 * eldeki liste döner. `cursor` verilirse (eski `?sonraki=` bağlantısı) yalnız o sayfa okunur.
 */
export async function loadPages<T>(
  load: (cursor?: string) => Promise<ListPage<T> | null>,
  { count, cursor }: { count: number; cursor?: string },
): Promise<ListPage<T> | null> {
  const first = await load(cursor);
  if (!first || cursor) return first;
  const items = [...first.items];
  let next = first.nextCursor;
  for (let page = 1; page < count && next; page++) {
    const more = await load(next);
    if (!more) break;
    items.push(...more.items);
    next = more.nextCursor;
  }
  return { items, ...(next ? { nextCursor: next } : {}) };
}

/**
 * Listenin bilinen toplamı (WEB-172, F1 sonuç sayısı): Go'nun liste yanıtında toplam yok. Liste baştan (`cursor`
 * yok) sonuna kadar (`nextCursor` yok) okunduysa toplam eldeki öğe sayısıdır; aksi hâlde bilinmez (`undefined`) ve
 * sayı uydurulmaz. Okuma hatasında (`'error'`) ya da yok (`null`) da bilinmez.
 */
export function knownTotal<T>(
  list: ListPage<T> | 'error' | null,
  cursor: string | undefined,
): number | undefined {
  if (list === null || list === 'error' || cursor || list.nextCursor) return undefined;
  return list.items.length;
}
