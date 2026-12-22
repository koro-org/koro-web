import 'server-only';

import { doorState } from '@/features/checkin/door';
import { fetchMine } from '@/features/me/server/fetch';
import { getGetEventUrl, type getEventResponse } from '@/lib/api/generated/endpoints/events/events';
import type { HomeNextEventDTO, HomeSummary } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import { isEventDay } from '../next-event';

export type NextEvent =
  | { state: 'none' }
  | {
      state: 'found';
      event: HomeNextEventDTO;
      /** Özette olmayan ayrıntı (`getEvent`); okunamazsa yok. */
      details?: {
        timeZone: string;
        requiresRegistration: boolean;
        capacity?: number;
        /** Bugün etkinlik günü ve kapı açık (girişte bilet okutma açık, yoklama kapanmamış). */
        door: boolean;
      };
    };

/**
 * Kulüp panelinin sıradaki etkinliği (WEB-177, WEB-202). Etkinliği ve kayıt sayısını Go seçer (`getOrgHomeSummary`
 * `next_event`): platform personeline hassas kategorideki etkinliği vermez (BE-295). Bu yüzden etkinlik listesinden
 * aranmaz ve `getEvent.confirmed_count` kullanılmaz; `getEvent` yalnız kontenjan, saat dilimi ve kapı içindir.
 *
 * `null`: özet bu okura kulübün sayılarını vermedi, "yaklaşan etkinlik yok" denemez.
 */
export async function loadNextEvent(
  summary: Pick<HomeSummary, 'metrics' | 'next_event'>,
  now: Date,
): Promise<NextEvent | null> {
  const event = summary.next_event;
  if (!event) return summary.metrics ? { state: 'none' } : null;
  try {
    const found = await fetchMine<getEventResponse>(getGetEventUrl(event.event_id));
    return {
      state: 'found',
      event,
      details: {
        timeZone: found.display_timezone,
        requiresRegistration: found.requires_registration,
        capacity: found.capacity,
        door: isEventDay(found, now) && doorState(found, now) === 'open',
      },
    };
  } catch (error) {
    if (error instanceof ApiError) return { state: 'found', event };
    throw error;
  }
}
