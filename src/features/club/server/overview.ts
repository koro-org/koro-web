import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getGetEventUrl,
  getListOrgEventsUrl,
  type getEventResponse,
  type listOrgEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import type { EventCardDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

import { pickNextEvent } from '../next-event';

/** Yayındaki etkinlikler bu kadar sayfa taranır (100'erli). Bitmiş ama tamamlanmamış etkinlikler başta birikebilir. */
const PAGE_LIMIT = 100;
const MAX_PAGES = 3;

export type NextEvent =
  | { state: 'none' }
  | {
      state: 'found';
      event: EventCardDTO;
      /** Onaylı kayıt sayısı (`getEvent.confirmed_count`); okunamazsa yok. */
      confirmed?: number;
    };

/**
 * Kulüp panelinin sıradaki etkinliği (WEB-177, `kulup-panel`): `listOrgEvents` (yalnız `published`, başlangıca göre)
 * taranır, ilk bitmemiş etkinliğin onaylı kayıt sayısı `getEvent`'ten okunur. Kişisel veri yok.
 *
 * Okuma Go'dan hata alırsa `null`: "yaklaşan etkinlik yok" denmez, bölüm çizilmez (yanlış bir sonuç göstermektense
 * hiç göstermemek). 401 yine giriş sayfasına yönlendirir (`fetchMine`).
 */
export async function loadNextEvent(orgId: string, now: Date): Promise<NextEvent | null> {
  try {
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const list = await fetchMine<listOrgEventsResponse>(
        getListOrgEventsUrl(orgId, {
          status: ['published'],
          sort: 'starts_at',
          limit: PAGE_LIMIT,
          ...(cursor ? { cursor } : {}),
        }),
      );
      const event = pickNextEvent(list.items, now);
      if (event) return { state: 'found', event, confirmed: await confirmedCount(event.event_id) };
      cursor = list.next_cursor;
      if (!cursor) return { state: 'none' };
    }
    // Üç sayfanın hepsi geçmişte kaldı: daha ilerisi taranmaz, "yok" da denmez.
    return null;
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}

async function confirmedCount(eventId: string): Promise<number | undefined> {
  try {
    return (await fetchMine<getEventResponse>(getGetEventUrl(eventId))).confirmed_count;
  } catch (error) {
    if (error instanceof ApiError) return undefined;
    throw error;
  }
}
