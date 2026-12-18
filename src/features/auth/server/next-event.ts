import 'server-only';

import { getFormatter } from 'next-intl/server';

import { loadEvent } from '@/features/events/data';
import { formatEventDay } from '@/features/events/detail';
import { parseEventKey } from '@/features/events/key';
import { EVENTS_PATH } from '@/features/public/paths';
import { routing } from '@/i18n/routing';

const LOCALE_PREFIX = new RegExp(`^/(?:${routing.locales.join('|')})(?=/)`);

/**
 * Girişe ya da kayda bir etkinlikten gelindiyse (koro-design B12/B13 `durum=etkinlikten`; `?next=` = public etkinlik
 * sayfası, `safeNextPath`'ten geçmiş) kartın başındaki etkinlik özeti. Etkinlik yalnız public önbellekli okumayla
 * (`loadEvent`) ve yalnız biçim doğruysa okunur; bulunamazsa özet çizilmez. Dönüş yolu yine `next`'tir.
 */
export async function nextEventSummary(next: string | undefined, kind: 'login' | 'register') {
  if (!next) return null;
  const path = next.split(/[?#]/)[0]!.replace(LOCALE_PREFIX, '');
  if (!path.startsWith(`${EVENTS_PATH}/`)) return null;
  const key = parseEventKey(path.slice(EVENTS_PATH.length + 1));
  if (!key) return null;
  const [event, format] = await Promise.all([loadEvent(key.eventId), getFormatter()]);
  if (!event) return null;
  const { timeZone } = event;
  const start = new Date(event.startsAt);
  const parts = [
    formatEventDay(format, start, timeZone),
    format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone }),
    ...(kind === 'login' && event.locationName ? [event.locationName] : []),
  ];
  return { title: event.title, startsAt: event.startsAt, timeZone, detail: parts.join(' · ') };
}
