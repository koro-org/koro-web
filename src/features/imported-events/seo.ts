import { dayKey } from '@/components/koro/dates';
import { summarize } from '@/features/public/text';

import { IMPORTED_EVENT_TIME_ZONE, type ImportedEventView } from './view';

/**
 * Meta açıklama: yalnız kaynaktan okunan olgular (kulüp, zaman, yer) ve kaynak satırı; `when` biçimlenmiş zamandır
 * (`formatImportedTime`). "Otomatik toplandı" yazılmaz (07 Ç-4). Uzunsa önce yer kırpılır: kaynak her zaman kalır.
 */
export function importedEventDescription(
  event: ImportedEventView,
  { when, sourceLabel }: { when: string; sourceLabel: string },
): string {
  return [
    event.club?.name,
    when,
    summarize(event.locationText, 60),
    `${sourceLabel}: ${event.sourceHost}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const dayOf = (iso: string) => dayKey(iso, IMPORTED_EVENT_TIME_ZONE);

/** Kaynak bitiş günü verip saat vermediyse Go günün sonunu (23:59) yazar: saat uydurulmaz, yalnız gün bildirilir. */
function endsAtDayEnd(iso: string): boolean {
  const next = new Date(Date.parse(iso) + 60_000).toISOString();
  return dayOf(next) !== dayOf(iso);
}

/**
 * Toplanan etkinliğin schema.org `Event`'i (WEB-131, Q-88). Yalnız kaynakta olan alanlar:
 * - `organizer` eşleşmiş kulüptür (`clubUrl` public sayfası); kulüp yoksa alan yok. Koro hiçbir alanda düzenleyen,
 *   yayıncı ya da bilet satıcısı değildir.
 * - `subjectOf` kaynak sayfadır (bilginin geldiği yer); `sameAs` değil, çünkü kaynak bir liste sayfası olabilir.
 * - `location` kaynağın yazdığı metindir (schema.org `Text`): adres mi, derslik mi, çevrim içi mi bilinmez.
 * - Durum, katılım biçimi, ücret ve kontenjan bilinmez: yazılmaz.
 */
export function importedEventJsonLd(
  event: ImportedEventView,
  url: string,
  clubUrl?: string,
): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    url,
    startDate: event.allDay ? dayOf(event.startsAt) : event.startsAt,
    ...(event.endsAt
      ? {
          endDate: event.allDay || endsAtDayEnd(event.endsAt) ? dayOf(event.endsAt) : event.endsAt,
        }
      : {}),
    ...(event.locationText ? { location: event.locationText } : {}),
    ...(event.imageUrl ? { image: [event.imageUrl] } : {}),
    ...(event.club
      ? { organizer: { '@type': 'Organization', name: event.club.name, url: clubUrl } }
      : {}),
    ...(event.sourceUrl
      ? {
          subjectOf: {
            '@type': 'WebPage',
            url: event.sourceUrl,
            datePublished: event.sourcePublishedAt,
          },
        }
      : {}),
  };
}
