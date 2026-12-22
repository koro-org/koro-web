import { dayKey } from '@/components/koro/dates';
import type { EventCardDTO } from '@/lib/api/generated/model';

/** Etkinlik şu an sürüyor mu (başladı, bitmedi). */
export function isOngoing(event: Pick<EventCardDTO, 'starts_at' | 'ends_at'>, now: Date): boolean {
  const at = now.getTime();
  return Date.parse(event.starts_at) <= at && Date.parse(event.ends_at) > at;
}

/** Bugün etkinlik günü mü (etkinliğin saat diliminde; birden çok günlü etkinlikte her günü). */
export function isEventDay(
  event: Pick<EventCardDTO, 'starts_at' | 'ends_at' | 'display_timezone'>,
  now: Date,
): boolean {
  const day = (value: Date | string) => dayKey(value, event.display_timezone);
  const today = day(now);
  return day(event.starts_at) <= today && today <= day(event.ends_at);
}
