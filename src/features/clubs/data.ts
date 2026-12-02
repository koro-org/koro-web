import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { type EventCardView, toEventCards } from '@/features/events/view';
import { getGetClubUrl, getListClubsUrl } from '@/lib/api/generated/endpoints/directory/directory';
import { getListEventsUrl } from '@/lib/api/generated/endpoints/events/events';
import type { ClubCardList, ClubDTO, EventCardList } from '@/lib/api/generated/model';
import { clubTag, orgTag, SITEMAP_TAG } from '@/lib/cache-tags';
import { listEventsQueryOrgIdMax } from '@/lib/api/generated/zod/events/events.zod';
import { serverEnv } from '@/lib/env';

import type { ClubFilters } from './filters';
import { type ClubCardView, type ClubView, toClubCardView, toClubView } from './view';

/** Kulüp ayrıntısı (`getClub`; `club_id` = org_id). Etiket `club:<slug>`: Go kulüp/org değişince gönderir. */
export async function loadClub(clubId: string): Promise<ClubView | null> {
  'use cache';
  const dto = await fetchPublic<ClubDTO>(getGetClubUrl(encodeURIComponent(clubId)));
  if (!dto || !(dto.org.status === 'active' || dto.org.status === 'suspended')) {
    cacheLife('minutes');
    return null;
  }
  cacheTag(clubTag(dto.org.slug));
  return toClubView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
}

export type ClubListPage = { items: ClubCardView[]; nextCursor?: string };

/**
 * Kulüp listesi (ad sırası). Yeni kulüp ve hassasiyet değişikliğinde Go `sitemap` etiketini gönderir; ad gibi
 * kart alanları için kısa ömür (`minutes`). Geçersiz imleç → `null` (404). Süzgeç önbellek anahtarına girer (WEB-069).
 */
export async function loadClubList(
  cursor?: string,
  limit = 25,
  filters: ClubFilters = {},
): Promise<ClubListPage | null> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const page = await fetchPublic<ClubCardList>(
    getListClubsUrl({ ...filters, limit, cursor, sort: 'name' }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  const mediaOrigin = serverEnv().KORO_PUBLIC_MEDIA_ORIGIN;
  return {
    items: page.items.map((item) => toClubCardView(item, mediaOrigin)),
    nextCursor: page.next_cursor || undefined,
  };
}

/** Adı eşleşen kulüplerin org kimlikleri (etkinlik listesinin kulüp süzgeci, WEB-069); üst sınır `listEvents` `org_id`. */
export async function loadClubOrgIds(name: string): Promise<string[]> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const page = await fetchPublic<ClubCardList>(
    getListClubsUrl({ q: name, sort: 'name', limit: listEventsQueryOrgIdMax }),
    { missing: LIST_MISSING },
  );
  return page?.items.map((item) => item.club_id) ?? [];
}

/** Kulüp sayfasında gösterilen geçmiş etkinlik sayısı (daraltılmış bölüm, AS §4.4). */
export const CLUB_PAST_EVENTS = 8;

/**
 * Kulübün geçmiş etkinlikleri (`listEvents?org_id&starts_to=<dün>`): Go tarih aralığı verilince biten etkinlikleri de
 * döndürür; yalnız `starts_to` = dünün sonu, bugün başlayanlar yaklaşanlarda kalır. Go sıralaması yalnız
 * başlangıç (eskiden yeniye) ya da yayın zamanı (yeniden eskiye) olduğu için en yenileri yaklaşık seçmek üzere
 * `-published_at`; sayfa başlangıca göre yeniden sıralar. Gün önbellek anahtarına girer (`beforeDay`); etiket
 * kulübünki (Go etkinlik değişince düzenleyen org etiketini gönderir). Hata (5xx, ağ) bölümü düşürür, sayfayı değil.
 */
export async function loadClubPastEvents(
  org: { orgId: string; kind: string; slug: string },
  beforeDay: string,
  limit = CLUB_PAST_EVENTS,
): Promise<EventCardView[]> {
  try {
    return await pastEvents(org, beforeDay, limit);
  } catch {
    return [];
  }
}

async function pastEvents(
  org: { orgId: string; kind: string; slug: string },
  beforeDay: string,
  limit: number,
): Promise<EventCardView[]> {
  'use cache';
  const tag = orgTag(org.kind, org.slug);
  if (tag) cacheTag(tag);
  cacheLife('hours');
  const page = await fetchPublic<EventCardList>(
    getListEventsUrl({ org_id: [org.orgId], starts_to: beforeDay, sort: '-published_at', limit }),
    { missing: LIST_MISSING },
  );
  return page ? toEventCards(page.items) : [];
}
