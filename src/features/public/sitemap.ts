import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import {
  getListClubsUrl,
  getListUniversitiesUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import { getListEventsUrl } from '@/lib/api/generated/endpoints/events/events';
import { getSearchOrgsUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
import type {
  ClubCardList,
  EventCardList,
  OrgCardList,
  UniversityList,
} from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';
import { SITEMAP_TAG } from '@/lib/cache-tags';

import { toEventCards } from '@/features/events/view';

import { fetchPublic } from './fetch';
import {
  CLUBS_PATH,
  clubPath,
  COMPANIES_PATH,
  companyPath,
  EVENTS_PATH,
  eventPath,
  isOrgSlug,
  UNIVERSITIES_PATH,
  universityPath,
} from './paths';

/** Liste başına üst sınır: 20 sayfa × 100 = 2000 kayıt (tek sitemap dosyası ≤ 50.000 URL). */
export const SITEMAP_PAGE_SIZE = 100;
export const SITEMAP_MAX_PAGES = 20;

type Page<T> = { items: T[]; next_cursor?: string };

/** Cursor'lı listeyi sınırlı sayıda sayfa boyunca dolaşır. Hata fırlar (boş sitemap yayımlanmasın). */
export async function collectPages<T>(
  urlFor: (cursor?: string) => string,
  maxPages = SITEMAP_MAX_PAGES,
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await fetchPublic<Page<T>>(urlFor(cursor));
    if (!page) break;
    out.push(...page.items);
    cursor = page.next_cursor || undefined;
    if (!cursor) break;
  }
  return out;
}

/**
 * Sitemap'teki public yollar (dil öneksiz). Önbellek `sitemap` etiketiyle (Go yayın/iptal, yeni kulüp, hassasiyet
 * ve org durumu değişince gönderir) + saatlik yenileme.
 * - Hassas kulüpler (`membership_private`) sitemap'e girmez (sayfaları açık kalır; Go webcache notu).
 * - Etkinlikler: Go varsayılanı bitmemiş public etkinlikler; biten etkinlik sitemap'ten düşer.
 * - Üniversiteler: etkin olanlar; Go dizin değişikliğinde etiket göndermez, saatlik yenilemeyle girer.
 */
export async function loadSitemapPaths(): Promise<string[]> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('hours');
  const limit = SITEMAP_PAGE_SIZE;
  const [clubs, companies, events, universities] = await Promise.all([
    collectPages<ClubCardList['items'][number]>((cursor) =>
      getListClubsUrl({ limit, cursor, sort: 'name' }),
    ),
    collectPages<OrgCardList['items'][number]>((cursor) =>
      getSearchOrgsUrl({ kind: 'company', sort: 'name', limit, cursor }),
    ),
    collectPages<EventCardList['items'][number]>((cursor) => getListEventsUrl({ limit, cursor })),
    collectPages<UniversityList['items'][number]>((cursor) =>
      getListUniversitiesUrl({ limit, cursor, sort: 'name' }),
    ),
  ]);
  return [
    CLUBS_PATH,
    ...clubs.filter((c) => !c.membership_private && isOrgSlug(c.slug)).map((c) => clubPath(c.slug)),
    COMPANIES_PATH,
    ...companies
      .filter((c) => c.kind === 'company' && isOrgSlug(c.slug))
      .map((c) => companyPath(c.slug)),
    EVENTS_PATH,
    ...toEventCards(events).map((e) => eventPath(e.eventId, e.slug)),
    UNIVERSITIES_PATH,
    ...universities
      .filter((u) => isUuid(u.university_id))
      .map((u) => universityPath(u.university_id)),
  ];
}
