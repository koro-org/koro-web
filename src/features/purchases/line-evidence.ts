import type { OrderLineDTO, SellerLineDTO } from '@/lib/api/generated/model';

/** Kalemin teslim kanıtı yenileme kuralı için okunan alanlar (alıcı, satıcı ve finans görünümlerinde ortak). */
export type EvidenceLine = Pick<OrderLineDTO, 'fulfillment_status' | 'dispute_window_ends_at'> &
  Partial<Pick<SellerLineDTO, 'paid_out_at'>>;

/**
 * Teslim kanıtı yenilenebilir mi (BE-158, yalnız ipucu; karar Go'nun, aksi 409 `orders.invalid_state`): kalem açık,
 * yani `disputed` ya da itiraz penceresi sürerken `marked`; satıcıya ödenmiş (`paid_out_at`) kalem kapalıdır.
 * Kapalı kalemde reddedilmiş kanıt artık yenilenmez: satıcı düğmeyi görmez, okur "yenilenecek" yerine "artık
 * yenilenemez" okur (`EvidenceFile closed`). Pencere bitip Go kalemi `fulfilled` yapana dek geçen kısa aralık da
 * saat karşılaştırmasıyla kapalı sayılır.
 */
export function deliveryEvidenceOpen(line: EvidenceLine, now: number = Date.now()): boolean {
  if (line.paid_out_at) return false;
  if (line.fulfillment_status === 'disputed') return true;
  if (line.fulfillment_status !== 'marked') return false;
  return !line.dispute_window_ends_at || Date.parse(line.dispute_window_ends_at) > now;
}
