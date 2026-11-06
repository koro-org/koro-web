import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getGetClubUrl, getListClubsUrl } from '@/lib/api/generated/endpoints/directory/directory';
import type { ClubCardList, ClubDTO } from '@/lib/api/generated/model';
import { clubTag, SITEMAP_TAG } from '@/lib/cache-tags';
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
