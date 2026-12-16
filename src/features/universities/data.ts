import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { type ClubCardView, toClubCardView } from '@/features/clubs/view';
import { loadEventList } from '@/features/events/data';
import type { EventCardView } from '@/features/events/view';
import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { collectPages } from '@/features/public/sitemap';
import {
  getGetUniversityUrl,
  getListClubsUrl,
  getListDepartmentsUrl,
  getListUniversitiesUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import type {
  ClubCardList,
  DepartmentDTO,
  UniversityDTO,
  UniversityList,
} from '@/lib/api/generated/model';
import {
  listClubsQueryLimitMax,
  listDepartmentsQueryLimitMax,
  listUniversitiesQueryLimitMax,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { listEventsQueryLimitMax } from '@/lib/api/generated/zod/events/events.zod';
import { SITEMAP_TAG } from '@/lib/cache-tags';
import { serverEnv } from '@/lib/env';

import type { UniversityListFilters } from './filters';
import {
  type DepartmentView,
  toDepartmentView,
  toUniversityCardView,
  toUniversityView,
  type UniversityCardView,
  type UniversityView,
} from './view';

/**
 * Public üniversite dizini: kamu verisi, kişisel veri yok; cookie'siz ve önbellekli. Go dizin değişikliğinde yayın
 * etiketi göndermez (`cache-tags.ts`): saatlik ömür, değişiklik en geç bir saatte görünür. Üniversite/bölüm
 * listesinde yalnız etkin kayıtlar gelir, etkin olmayan üniversitenin ayrıntısı Go'da 404'tür.
 */
export type UniversityListPage = { items: UniversityCardView[]; nextCursor?: string };

/**
 * Üniversite listesi (ad sırası), araması ve şehir/tür süzgeci (`filters`, WEB-112; süzgeç önbellek anahtarına girer).
 * Geçersiz imleç → `null` (404).
 */
export async function loadUniversityList(
  cursor?: string,
  q?: string,
  limit = 24,
  filters: UniversityListFilters = {},
): Promise<UniversityListPage | null> {
  'use cache';
  cacheLife('hours');
  const page = await fetchPublic<UniversityList>(
    getListUniversitiesUrl({ limit, cursor, q, sort: 'name', ...filters }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  return {
    items: page.items.map(toUniversityCardView),
    nextCursor: page.next_cursor || undefined,
  };
}

/**
 * Bütün etkin üniversiteler, ad sırasıyla (WEB-112): kulüp listesinin üniversite çipleri (kısa ad) ve üniversite
 * listesinin şehir çipleri bundan. Saatlik ömür (liste gibi); `collectPages` sınırı 2000 kayıt.
 */
export async function loadUniversityDirectory(): Promise<UniversityCardView[]> {
  'use cache';
  cacheLife('hours');
  const items = await collectPages<UniversityList['items'][number]>((cursor) =>
    getListUniversitiesUrl({ limit: listUniversitiesQueryLimitMax, cursor, sort: 'name' }),
  );
  return items.map(toUniversityCardView);
}

/** Üniversite ve fakülteleri (`getUniversity`). Yoksa ya da etkin değilse `null`. */
export async function loadUniversity(universityId: string): Promise<UniversityView | null> {
  'use cache';
  cacheLife('hours');
  const dto = await fetchPublic<UniversityDTO>(getGetUniversityUrl(universityId));
  return dto ? toUniversityView(dto) : null;
}

/** Üniversitenin bölümlerinin tamamı: fakültelere dağıtılacağı için sayfa sayfa değil (`collectPages` sınırı 2000). */
export async function loadUniversityDepartments(universityId: string): Promise<DepartmentView[]> {
  'use cache';
  cacheLife('hours');
  const items = await collectPages<DepartmentDTO>((cursor) =>
    getListDepartmentsUrl(universityId, { limit: listDepartmentsQueryLimitMax, cursor }),
  );
  return items.map(toDepartmentView);
}

export type UniversityClubs = { items: ClubCardView[]; hasMore: boolean };

/**
 * Üniversitenin kulüplerinin ilk sayfası (`listClubs?university_id`, ad sırası). Kart alanları kulüp listesiyle aynı
 * ömürde (`loadClubList`): `sitemap` etiketi + kısa ömür. Devamı kulüp listesine bağlantıyla (`hasMore`).
 */
export async function loadUniversityClubs(
  universityId: string,
  limit = 12,
): Promise<UniversityClubs> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const page = await fetchPublic<ClubCardList>(
    getListClubsUrl({ university_id: universityId, limit, sort: 'name' }),
  );
  const mediaOrigin = serverEnv().KORO_PUBLIC_MEDIA_ORIGIN;
  return {
    items: (page?.items ?? []).map((item) => toClubCardView(item, mediaOrigin)),
    hasMore: Boolean(page?.next_cursor),
  };
}

export type UniversityClubOption = { clubId: string; name: string };

/**
 * Üniversitenin bütün kulüpleri, ad sırasıyla (`listClubs?university_id`; WEB-085 üniversite paneli istatistik
 * süzgeci). Yalnız kimlik ve ad; ömür kulüp listesiyle aynı (`sitemap` etiketi) ama seçenek listesi saatlik.
 */
export async function loadUniversityClubOptions(
  universityId: string,
): Promise<UniversityClubOption[]> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('hours');
  const items = await collectPages<ClubCardList['items'][number]>((cursor) =>
    getListClubsUrl({
      university_id: universityId,
      limit: listClubsQueryLimitMax,
      sort: 'name',
      cursor,
    }),
  );
  return items.map((c) => ({ clubId: c.club_id, name: c.name }));
}

/** Kampüs sayfasının okuduğu en çok yaklaşan etkinlik (kategori sayıları ve "Bu hafta" şeridi bundan). */
export const CAMPUS_EVENTS_LIMIT = listEventsQueryLimitMax;

/**
 * Kampüsün yaklaşan public etkinlikleri (`listEvents?university_id`: üniversitenin kendi org'u ve kulüpleri; Go
 * varsayılanı: bitmemiş, en yakın önce). Önbellek ve etiket etkinlik listesiyle aynı (`loadEventList`). Etkinlikler
 * sayfanın ikincil içeriğidir: Go hatası (5xx, ağ) bölümü boş bırakır, sayfayı düşürmez.
 */
export async function loadCampusEvents(universityId: string): Promise<CampusEvents> {
  try {
    const page = await loadEventList(undefined, CAMPUS_EVENTS_LIMIT, {
      university_id: [universityId],
    });
    return { items: page?.items ?? [], complete: !page?.nextCursor };
  } catch {
    return { items: [], complete: false };
  }
}

/** `complete`: liste kampüsün bütün yaklaşan etkinlikleri (sayılar tam). */
export type CampusEvents = { items: EventCardView[]; complete: boolean };
