import 'server-only';

import { cacheLife } from 'next/cache';

import { apiLocale } from '@/i18n/api-locale';
import type { Locale } from '@/i18n/routing';
import {
  getListDepartmentsUrl,
  getListSkillsUrl,
  getListUniversitiesUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { DepartmentList, SkillList, UniversityList } from '@/lib/api/generated/model';
import {
  listDepartmentsQueryLimitMax,
  listSkillsQueryLimitMax,
  listUniversitiesQueryLimitMax,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { publicFetch } from '@/lib/api/server';

/**
 * Profil formlarının seçenek listeleri: **public** dizin verisi (beceri kataloğu, üniversitenin bölümleri; kişisel
 * veri yok), bu yüzden cookie'siz `publicFetch` + "use cache". Go bu listeler için yayın etiketi göndermez
 * (`cache-tags.ts`): saatlik ömür; yeni beceri/bölüm en geç bir saatte görünür. Kişinin seçtikleri (profil) bu
 * dosyaya girmez; o veri `fetchMine` ile istek başına okunur.
 *
 * Profildeki becerinin adı okurun dilindeki katalogdan eşlenir; katalogda yoksa profilin kendi adı
 * (`StudentSkillDTO.name`, BE-123), o da boşsa kimlik (`skillName`). Sayfa sayısı sınırlıdır (`MAX_PAGES`).
 */
const MAX_PAGES = 20;

type Page<T> = { items: T[]; next_cursor?: string };

async function allPages<T>(url: (cursor?: string) => string, locale: Locale): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const res = await publicFetch<{ data: Page<T> }>(url(cursor), {
      headers: { 'Accept-Language': apiLocale(locale) },
    });
    items.push(...res.data.items);
    cursor = res.data.next_cursor;
    if (!cursor) break;
  }
  return items;
}

export type SkillOption = { skillId: string; name: string; category: string };

export async function loadSkillCatalog(locale: Locale): Promise<SkillOption[]> {
  'use cache';
  cacheLife('hours');
  const items = await allPages<SkillList['items'][number]>(
    (cursor) => getListSkillsUrl({ limit: listSkillsQueryLimitMax, cursor }),
    locale,
  );
  return items.map((s) => ({ skillId: s.skill_id, name: s.name, category: s.category }));
}

export type DepartmentOption = { departmentId: string; name: string; degreeLevel: string };

export async function loadDepartments(
  universityId: string,
  locale: Locale,
): Promise<DepartmentOption[]> {
  'use cache';
  cacheLife('hours');
  const items = await allPages<DepartmentList['items'][number]>(
    (cursor) =>
      getListDepartmentsUrl(universityId, { limit: listDepartmentsQueryLimitMax, cursor }),
    locale,
  );
  return items.map((d) => ({
    departmentId: d.department_id,
    name: d.name,
    degreeLevel: d.degree_level,
  }));
}

export type UniversityOption = { universityId: string; name: string };

/** Üniversite kataloğu (public dizin; WEB-013 şirket keşif süzgeci). Ada göre sıralı. */
export async function loadUniversityCatalog(locale: Locale): Promise<UniversityOption[]> {
  'use cache';
  cacheLife('hours');
  const items = await allPages<UniversityList['items'][number]>(
    (cursor) => getListUniversitiesUrl({ limit: listUniversitiesQueryLimitMax, cursor }),
    locale,
  );
  return items
    .map((u) => ({ universityId: u.university_id, name: u.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
