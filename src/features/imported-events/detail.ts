import { toEtkinlikKaynagi } from '@/components/koro/kaynak';
import type { ImportedEventDetailView } from '@/features/events/components/imported-event-detail';
import { clubPath } from '@/features/public/paths';

import { IMPORTED_EVENT_TIME_ZONE, type ImportedEventView } from './view';

/**
 * Toplanan etkinlik → D şablonunun toplanan varyantı (`ImportedEventDetail`, WEB-099; saf). Kaynak türü alan adından
 * (BE-230 `source_kind`/`source_handle` gelene dek), kulüp sayfası yolu katalog eşleşmesinden. Kopyalanmış afiş
 * (Q-84) ve dış başvuru formu public DTO'da henüz yok (BE-230): alanlar gelince `posterUrl`/`formUrl` buradan bağlanır.
 */
export function toImportedEventDetailView(event: ImportedEventView): ImportedEventDetailView {
  return {
    title: event.title,
    startsAt: event.startsAt,
    ...(event.endsAt ? { endsAt: event.endsAt } : {}),
    allDay: event.allDay,
    timeZone: IMPORTED_EVENT_TIME_ZONE,
    ...(event.locationText ? { locationText: event.locationText } : {}),
    ...(event.imageUrl ? { posterUrl: event.imageUrl } : {}),
    ...(event.registrationUrl ? { formUrl: event.registrationUrl } : {}),
    category: event.category,
    ...(event.ended ? { ended: true } : {}),
    source: toEtkinlikKaynagi({
      host: event.sourceHost,
      url: event.sourceUrl,
      kind: event.sourceKind,
      handle: event.sourceHandle,
      publishedAt: event.sourcePublishedAt,
    }) ?? {
      kind: 'web',
      host: event.sourceHost,
    },
    ...(event.club ? { club: { name: event.club.name, href: clubPath(event.club.slug) } } : {}),
  };
}
