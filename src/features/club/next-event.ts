import type { EventCardDTO } from '@/lib/api/generated/model';

/**
 * Kulüp panelinin "Sıradaki etkinlik"i (WEB-177, `kulup-panel`): `listOrgEvents` başlangıca göre artan sıralı döner
 * (Go'nun tek sırası). Yayındaki ve bitmemiş ilk etkinlik seçilir; sürmekte olan etkinlik de sıradakidir (bitişi
 * gelmedi). İstatistik dönemi burada rol oynamaz: dönem dışındaki yaklaşan etkinlik de bulunur.
 */
export function pickNextEvent(items: readonly EventCardDTO[], now: Date): EventCardDTO | undefined {
  const at = now.getTime();
  return items.find((e) => e.status === 'published' && Date.parse(e.ends_at) > at);
}

/** Etkinlik şu an sürüyor mu (başladı, bitmedi). */
export function isOngoing(event: Pick<EventCardDTO, 'starts_at' | 'ends_at'>, now: Date): boolean {
  const at = now.getTime();
  return Date.parse(event.starts_at) <= at && Date.parse(event.ends_at) > at;
}
