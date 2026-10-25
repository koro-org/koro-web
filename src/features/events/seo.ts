import { summarize } from '@/features/public/text';

import { richPlainText } from './rich-text';
import type { EventView } from './view';

const STATUS: Record<EventView['status'], string> = {
  published: 'https://schema.org/EventScheduled',
  completed: 'https://schema.org/EventScheduled',
  cancelled: 'https://schema.org/EventCancelled',
};

const MODE: Record<EventView['format'], string> = {
  in_person: 'https://schema.org/OfflineEventAttendanceMode',
  online: 'https://schema.org/OnlineEventAttendanceMode',
  hybrid: 'https://schema.org/MixedEventAttendanceMode',
};

/** Meta açıklama: özet, yoksa açıklamanın düz metni. */
export function eventDescription(event: EventView): string | undefined {
  return summarize(event.summary) ?? summarize(richPlainText(event.description));
}

/**
 * schema.org `Event`. Çevrim içi bağlantı (`online_url`) public değildir; `VirtualLocation` adressiz yazılır.
 * `organizerUrl`: düzenleyenin public sayfası varsa (kulüp) mutlak adresi.
 */
export function eventJsonLd(event: EventView, url: string, organizerUrl?: string): object {
  const place =
    event.format !== 'online' && (event.locationName || event.address || event.city)
      ? {
          '@type': 'Place',
          name: event.locationName ?? event.city,
          address: {
            '@type': 'PostalAddress',
            streetAddress: event.address,
            addressLocality: event.city,
          },
        }
      : undefined;
  const virtual = event.format !== 'in_person' ? { '@type': 'VirtualLocation' } : undefined;
  const location = [place, virtual].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    url,
    description: eventDescription(event),
    ...(event.coverUrl ? { image: [event.coverUrl] } : {}),
    startDate: event.startsAt,
    endDate: event.endsAt,
    eventStatus: STATUS[event.status],
    eventAttendanceMode: MODE[event.format],
    ...(location.length ? { location: location.length === 1 ? location[0] : location } : {}),
    organizer: { '@type': 'Organization', name: event.organizer.name, url: organizerUrl },
    ...(event.capacity ? { maximumAttendeeCapacity: event.capacity } : {}),
  };
}
