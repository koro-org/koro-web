import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import type { EventCardView } from '@/features/events/view';

import { eventPath } from './paths';

/**
 * Etkinlik kartı eşlemeleri (WEB-100; 07 Ç-4: Koro etkinliği ve toplanan etkinlik tek `EtkinlikKarti`). Kulüp ve
 * üniversite sayfaları ve (WEB-098) liste sayfaları aynı eşlemeyi kullanır; kart DTO görmez.
 *
 * Kapak: `EventCardView` henüz `cover_public_url` taşımıyor (WEB-098 ekleyecek, `coverUrl`); alan gelince kart afişi
 * kendiliğinden gösterir, o zamana dek yedek kapak (düzenleyen kulübün kadrajı + adı).
 */
export function koroEventKart(
  event: EventCardView & { coverUrl?: string },
  { organizer = true }: { organizer?: boolean } = {},
): EtkinlikKartiVerisi {
  const place = event.locationName ?? event.city;
  return {
    id: event.eventId,
    kind: 'koro',
    href: eventPath(event.eventId, event.slug),
    title: event.title,
    startsAt: event.startsAt,
    timeZone: event.timeZone,
    ...(organizer ? { organizer: { name: event.organizer.name } } : {}),
    ...(event.format === 'online' ? { online: true } : place ? { place } : {}),
    ...(event.coverUrl ? { imageUrl: event.coverUrl } : {}),
    // Yedek kapak düzenleyene göre: aynı kulübün etkinlikleri aynı kadrajı ve kulüp adını taşır.
    coverSeed: event.organizer.slug || event.eventId,
    coverLabel: event.organizer.name,
    ...(event.status === 'cancelled' ? { cancelled: true } : {}),
  };
}

/** Başlangıca göre sıralar (yakın önce; `desc` ile geçmiş listesi en yeni önce) ve kimliğe göre tekilleştirir. */
export function sortEventCards(
  cards: readonly EtkinlikKartiVerisi[],
  order: 'asc' | 'desc' = 'asc',
): EtkinlikKartiVerisi[] {
  const seen = new Set<string>();
  const unique = cards.filter((card) => {
    const key = `${card.kind}:${card.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const sign = order === 'asc' ? 1 : -1;
  return unique.sort(
    (a, b) => sign * (Date.parse(a.startsAt) - Date.parse(b.startsAt)) || a.id.localeCompare(b.id),
  );
}
