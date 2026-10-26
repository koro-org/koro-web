/**
 * İmleçli liste sayfalarını görünüm modeline çevirme (WEB-017'de finans için yazıldı, WEB-024'te iade talepleri de
 * kullanır; yönergesiz modül: sunucu sayfası ve tarayıcı bileşeni ortak). Ekrana ve bileşen durumuna yalnız eşlemenin
 * izin listesindeki alanlar girer.
 */

/** İmleçli listenin öğeleri görünüm modeline (sunucuda ilk sayfa). */
export function mapPage<T, V>(
  page: { items: readonly T[]; next_cursor?: string },
  map: (item: T) => V,
): { items: V[]; next_cursor?: string } {
  return { items: page.items.map(map), next_cursor: page.next_cursor };
}

/**
 * `useCursorPages` için sonraki sayfa: Go'nun yanıtı istemcide de önce görünüm modeline çevrilir (izin listesi dışı
 * alan bileşen durumuna girmez). Hata yanıtı olduğu gibi döner (`okData` `ApiError`'a çevirir).
 */
export async function mappedPage<T, V>(
  request: Promise<{ status: number; data: unknown }>,
  map: (item: T) => V,
): Promise<{ status: number; data: unknown }> {
  const response = await request;
  if (response.status < 200 || response.status >= 300) return response;
  return {
    status: response.status,
    data: mapPage(response.data as { items: T[]; next_cursor?: string }, map),
  };
}
