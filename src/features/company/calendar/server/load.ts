import 'server-only';

import { loadClubOrgIds } from '@/features/clubs/data';
import { fetchMine } from '@/features/me/server/fetch';
import {
  getListEventsUrl,
  type listEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';

import { type CalendarEvent, type CalendarFilters, toCalendarEvent } from '../model';

/** Sayfa boyu (sözleşmenin üst sınırı) ve pencere başına en çok sayfa: 500 etkinlik (tasarım §5.1 sınırı). */
const PAGE_LIMIT = 100;
const MAX_PAGES = 5;

export type CalendarEvents = { events: CalendarEvent[]; truncated: boolean };

/**
 * Pencerenin etkinlikleri (`listEvents`, `starts_from`/`starts_to` gün olarak, iki uç dahil; Go tarih aralığında
 * bitenleri de döndürür). Oturumlu, önbelleksiz okuma (`fetchMine`): panel kodunda "use cache" yok. Başlangıca göre
 * sıralı sayfalar en çok `MAX_PAGES` kez okunur; devam imleci kalırsa `truncated` ("üniversite ya da kategoriyle
 * daraltın"). Kulüp süzgeci adı `listClubs` ile org kimliklerine çevrilir (public liste kalıbı); eşleşen kulüp yoksa
 * liste boş. Go 4xx'i (ör. geçersiz süzgeç) sayfa hata sınırına gider.
 */
export async function loadCalendarEvents(
  filters: CalendarFilters,
  window: { from: string; to: string },
): Promise<CalendarEvents> {
  // `tracked` Go süzgeci değil: sayfa takip özetiyle süzer (WEB-187).
  const { club, university_id, tracked: _tracked, ...rest } = filters;
  const orgIds = club ? await loadClubOrgIds(club) : undefined;
  if (orgIds?.length === 0) return { events: [], truncated: false };
  const query = {
    ...rest,
    ...(university_id ? { university_id: [university_id] } : {}),
    ...(orgIds ? { org_id: orgIds } : {}),
    starts_from: window.from,
    starts_to: window.to,
  };
  const events: CalendarEvent[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const page = await fetchMine<listEventsResponse>(
      getListEventsUrl({ ...query, limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) }),
    );
    for (const dto of page.items) {
      const event = toCalendarEvent(dto);
      if (event && event.day >= window.from && event.day <= window.to) events.push(event);
    }
    const next = page.next_cursor || undefined;
    if (!next || next === cursor) return { events, truncated: false };
    cursor = next;
  }
  return { events, truncated: true };
}
