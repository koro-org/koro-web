import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { toEtkinlikKaynagi } from '@/components/koro/kaynak';
import type { EventCardView } from '@/features/events/view';
import {
  IMPORTED_EVENT_TIME_ZONE,
  importedEventPath,
  type ImportedEventView,
} from '@/features/imported-events/view';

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
    endsAt: event.endsAt,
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

/**
 * Otomatik toplanan etkinlik → kart (WEB-098; 07 Ç-4: Koro etkinliğiyle aynı kart, fark yalnız `kind` ve sağ alttaki
 * düz metin kaynak rozeti). "Otomatik toplandı" (`label`) yazılmaz; kaynak alan adı ya da "Instagram" (BE-230
 * `source_kind` gelince). Afiş (Q-84, BE-230 `image_url`) gelene dek yedek kapak: kulübe, kulüp yoksa kategoriye göre
 * kadraj. Kulüp katalogda eşleşmişse düzenleyen satırı ve kapak çipi onun adı.
 */
export function importedEventKart(
  event: ImportedEventView,
  { organizer = true }: { organizer?: boolean } = {},
): EtkinlikKartiVerisi {
  const source = toEtkinlikKaynagi({ host: event.sourceHost, url: event.sourceUrl });
  return {
    id: event.id,
    kind: 'imported',
    href: importedEventPath(event.id),
    title: event.title,
    startsAt: event.startsAt,
    ...(event.endsAt ? { endsAt: event.endsAt } : {}),
    ...(event.allDay ? { allDay: true } : {}),
    timeZone: IMPORTED_EVENT_TIME_ZONE,
    ...(organizer && event.club ? { organizer: { name: event.club.name } } : {}),
    ...(event.locationText ? { place: event.locationText } : {}),
    coverSeed: event.club?.slug ?? event.category,
    ...(event.club ? { coverLabel: event.club.name } : {}),
    ...(source ? { source } : {}),
  };
}
