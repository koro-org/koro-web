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
 * Hazır public afiş varsa onu kullan. Düzenleyenin üniversitesi kart yanıtında yoktur.
 * Üniversite kısaltması yalnız kulüp ya da kampüs bilgisi zaten biliniyorsa eklenir.
 */
export function koroEventKart(
  event: EventCardView,
  { organizer = true }: { organizer?: boolean } = {},
): EtkinlikKartiVerisi {
  const place = [...new Set([event.locationName, event.city].filter(Boolean))].join(' · ');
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
    coverSeed: event.organizer.slug || event.eventId,
    ...(event.status === 'cancelled' ? { cancelled: true } : {}),
  };
}

/** Yalnız okulunun bilindiği kulüp ve kampüs listelerinde kullanılır. */
export function withUniversity(
  cards: readonly EtkinlikKartiVerisi[],
  shortName?: string,
): readonly EtkinlikKartiVerisi[] {
  if (!shortName) return cards;
  return cards.map((card) => {
    const { organizer } = card;
    if (!organizer || organizer.university || organizer.name.split(/\s+/).includes(shortName)) {
      return card;
    }
    return { ...card, organizer: { ...organizer, university: shortName } };
  });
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
 * `source_kind` gelince). Afiş yoksa yedek kapak kulübe, kulüp yoksa kategoriye göre kadrajlanır.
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
    ...(event.imageUrl ? { imageUrl: event.imageUrl } : {}),
    ...(source ? { source } : {}),
  };
}
