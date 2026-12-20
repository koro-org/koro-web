import type { FollowList } from '@/lib/api/generated/model';

/**
 * Boş bildirim listesinin yönü (WEB-178, UX `ogrenci-bildirim-yonu`): okurun takipleri (`listMyFollows`, ilk sayfa)
 * neyi önereceğini söyler.
 * - `discover`: takip yok ya da takipler okunamadı → "Kulüpleri keşfet" (koro-design B19 boş durumu).
 * - `allOff`: takip var ve bilinen her takibin bildirimi kapalı (liste tek sayfa) → "Bildirimleri yönet" (Kulüplerim ›
 *   Takip; kulüp başına anahtar). Yeniden kulüp önerilmez.
 * - `quiet`: en az bir takibin bildirimi açık ya da liste ilk sayfaya sığmadı → yeni haber yok, tercihler bağlantısı.
 * Yalnız gösterim ipucudur; bildirim gönderme kararı Go'nundur.
 */
export type NotificationsEmptyKind = 'discover' | 'allOff' | 'quiet';

export function notificationsEmptyKind(
  follows: Pick<FollowList, 'items' | 'next_cursor'> | null,
): NotificationsEmptyKind {
  if (!follows || follows.items.length === 0) return 'discover';
  if (!follows.next_cursor && follows.items.every((f) => !f.notify)) return 'allOff';
  return 'quiet';
}
