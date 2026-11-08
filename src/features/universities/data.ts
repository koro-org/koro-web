import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { type ClubCardView, toClubCardView } from '@/features/clubs/view';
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
} from '@/lib/api/generated/zod/directory/directory.zod';
import { SITEMAP_TAG } from '@/lib/cache-tags';
import { serverEnv } from '@/lib/env';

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

/** Üniversite listesi (ad sırası) ve araması. Geçersiz imleç → `null` (404). */
export async function loadUniversityList(
  cursor?: string,
  q?: string,
  limit = 24,
): Promise<UniversityListPage | null> {
  'use cache';
  cacheLife('hours');
  const page = await fetchPublic<UniversityList>(
    getListUniversitiesUrl({ limit, cursor, q, sort: 'name' }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  return {
    items: page.items.map(toUniversityCardView),
    nextCursor: page.next_cursor || undefined,
  };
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
