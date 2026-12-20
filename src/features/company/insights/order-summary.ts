import { type KeyCount, OrderCardDTOStatus } from '@/lib/api/generated/model';

/**
 * Sponsorlu etkinliğin sipariş durumları (WEB-169, R-008 E11; `SponsoredEventDTO.order_statuses`). Go diziyi anahtar
 * sırasıyla verir ve sıra sözleşmede güvence değildir; eski etiket ilk öğeyi alıyordu ("Tamamlandı" + "Teslim sürüyor"
 * birlikteyken sıraya göre yalnız biri görünüyordu). Burada sıra sabittir: sözleşmenin sipariş yaşam döngüsü
 * (`OrderCardDTOStatus`: ödeme bekliyor → … → itirazlı), bilinmeyen anahtar sonda ve ada göre. Sayısı 0 olan düşer,
 * aynı anahtar iki kez gelirse toplanır. Sayı hesaplanmaz; yalnız sıralanır.
 */
const SIRA: readonly string[] = Object.keys(OrderCardDTOStatus);

const sira = (key: string) => {
  const i = SIRA.indexOf(key);
  return i === -1 ? SIRA.length : i;
};

export function siparisDurumlari(statuses: readonly KeyCount[]): KeyCount[] {
  const toplam = new Map<string, number>();
  for (const { key, count } of statuses) {
    if (count > 0) toplam.set(key, (toplam.get(key) ?? 0) + count);
  }
  return [...toplam]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => sira(a.key) - sira(b.key) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
