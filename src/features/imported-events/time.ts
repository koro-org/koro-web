import type { useFormatter } from 'next-intl';

import { dayKey } from '@/components/koro/dates';

import { IMPORTED_EVENT_TIME_ZONE } from './view';

type Formatter = Pick<ReturnType<typeof useFormatter>, 'dateTime' | 'dateTimeRange'>;

/**
 * Toplanan etkinliğin zamanı (sunucuda `getFormatter`, istemcide `useFormatter`): Europe/Istanbul'da; kaynak saat
 * vermediyse (`all_day`) yalnız tarih; bitiş varsa aralık. Biçim tek yerde.
 */
export function formatImportedTime(
  format: Formatter,
  event: { startsAt: string; endsAt?: string; allDay: boolean },
): string {
  const options = event.allDay
    ? ({ dateStyle: 'long', timeZone: IMPORTED_EVENT_TIME_ZONE } as const)
    : ({ dateStyle: 'long', timeStyle: 'short', timeZone: IMPORTED_EVENT_TIME_ZONE } as const);
  const start = new Date(event.startsAt);
  if (!event.endsAt) return format.dateTime(start, options);
  return format.dateTimeRange(start, new Date(event.endsAt), options);
}

/**
 * Etkinlik bitti mi: bitiş verildiyse bitiş anı geçince, verilmediyse başladığı gün (Europe/Istanbul) bitince. Go'nun
 * `ended` kuralıyla aynı (BE-242); alan sözleşmeye gelince buradan değil DTO'dan okunur.
 */
export function isImportedEventEnded(
  event: { startsAt: string; endsAt?: string },
  now: number,
): boolean {
  if (event.endsAt) return Date.parse(event.endsAt) <= now;
  return dayKey(event.startsAt, IMPORTED_EVENT_TIME_ZONE) < dayKey(now, IMPORTED_EVENT_TIME_ZONE);
}
