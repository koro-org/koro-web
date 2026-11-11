import { FROM_PARAM, TO_PARAM } from '@/features/audit/filters';
import { EVENT_PARAM, type SearchParams } from '@/features/org/list';
import { GetCompanyStatsQueryParams } from '@/lib/api/generated/zod/stats/stats.zod';
import { isUuid } from '@/lib/ids';

import type { StatsQuery } from './range';

/**
 * Panel istatistiklerinin süzgeçleri (WEB-085, BE-190; saf, birim testli). Tarih aralığıyla aynı GET formunda, adreste
 * Türkçe adlarla durur (kişisel değil: dizin kimliği, sınıf, kulübün kendi etkinliği). Go'nun parametreleri:
 *
 * - kulüp: `event_id` (kulübün bir etkinliği, tarihten bağımsız; yalnız etkinlik kartı).
 * - şirket: `university_id`, `department_id`, `class_year`, `club_category` (yalnız kitle ve dağıtım kartları; bölüm
 *   üniversitesiyle; kulüp kategorisi tek değer, yalnız bu kategoriyi adıyla anan kitle ve gönderimler, BE-207).
 * - üniversite: `faculty_id` ya da `department_id` (ikisi birden 422; öğrenci kartı), `club_id` (kulüp etkinliği).
 *
 * Go'ya gitmeden yalnız Go'nun reddedeceği biçim elenir (kimlik UUID değil, sınıf 1–8 dışı, sözleşmenin listesinde
 * olmayan kulüp kategorisi, fakülte + bölüm birlikte)
 * ve `rejected`'a nedeniyle yazılır; alan o nedeni gösterir, süzgeç uygulanmaz. Seçenek listesinde olmayan değer
 * (`keepKnown`) de aynı yoldan düşer: ekranda seçili görünen süzgeçle uygulanan süzgeç hep aynıdır. İstemci sayı
 * hesaplamaz; daraltılmış sayılar da Go'nundur.
 */
export const STATS_FILTER_PARAMS = {
  event_id: EVENT_PARAM,
  university_id: 'universite',
  department_id: 'bolum',
  class_year: 'sinif',
  faculty_id: 'fakulte',
  club_id: 'kulup',
  club_category: 'kategori',
} as const;

export type StatsFilterKey = keyof typeof STATS_FILTER_PARAMS;

export const PANEL_FILTERS = {
  club: ['event_id'],
  company: ['university_id', 'department_id', 'class_year', 'club_category'],
  university: ['faculty_id', 'department_id', 'club_id'],
} as const satisfies Record<string, readonly StatsFilterKey[]>;

export type StatsPanel = keyof typeof PANEL_FILTERS;

/** Sınıf süzgecinin değerleri (sözleşme `^[1-8]$`). */
export const CLASS_YEARS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

/**
 * Kulüp kategorisi süzgecinin değerleri (sözleşmenin sabit listesi, BE-207; hassas kategoriler ve "Diğer" yok). Etiketler
 * kulüp kataloğuyla ortak (`clubs.categories.<değer>`).
 */
export const STATS_CLUB_CATEGORIES =
  GetCompanyStatsQueryParams.shape.club_category.unwrap().options;

/**
 * Süzgecin uygulanmama nedeni (alanda gösterilir): biçim/Go reddi, listede yok, fakülteyle birlikte bölüm, üniversitesiz
 * bölüm (şirkette bölüm listesi üniversiteye bağlı).
 */
export type FilterRejection = 'invalid' | 'unknown' | 'conflict' | 'needsUniversity';

export type StatsFilterQuery = Partial<Record<StatsFilterKey, string>>;

export type StatsFilters = {
  query: StatsFilterQuery;
  rejected: Partial<Record<StatsFilterKey, FilterRejection>>;
};

export const NO_FILTERS: StatsFilters = { query: {}, rejected: {} };

function one(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.trim() || undefined;
}

function wellFormed(key: StatsFilterKey, value: string): boolean {
  if (key === 'class_year') return (CLASS_YEARS as readonly string[]).includes(value);
  if (key === 'club_category') return (STATS_CLUB_CATEGORIES as readonly string[]).includes(value);
  return isUuid(value);
}

export function statsFilters(search: SearchParams, panel: StatsPanel): StatsFilters {
  const out: StatsFilters = { query: {}, rejected: {} };
  for (const key of PANEL_FILTERS[panel]) {
    const value = one(search, STATS_FILTER_PARAMS[key]);
    if (value === undefined) continue;
    if (wellFormed(key, value)) out.query[key] = value;
    else out.rejected[key] = 'invalid';
  }
  // Go: fakülte ve bölüm birlikte 422 `query.department_id`; aynı alan, aynı karar.
  if (panel === 'university' && out.query.faculty_id && out.query.department_id) {
    return reject(out, 'department_id', 'conflict');
  }
  // Şirkette bölüm seçeneği üniversitenin bölümleridir; üniversitesiz bölüm seçili görünemez.
  if (panel === 'company' && out.query.department_id && !out.query.university_id) {
    return reject(out, 'department_id', 'needsUniversity');
  }
  return out;
}

export function reject(
  filters: StatsFilters,
  key: StatsFilterKey,
  why: FilterRejection,
): StatsFilters {
  const { [key]: _dropped, ...query } = filters.query;
  return { query, rejected: { ...filters.rejected, [key]: why } };
}

/** Seçenek listesinde olmayan değer düşer (`unknown`); liste yüklenemediyse (`undefined`) karar Go'nundur. */
export function keepKnown(
  filters: StatsFilters,
  key: StatsFilterKey,
  known: readonly string[] | undefined,
): StatsFilters {
  const value = filters.query[key];
  if (value === undefined || known === undefined || known.includes(value)) return filters;
  return reject(filters, key, 'unknown');
}

/** Uygulanan süzgeç var mı (bölüm notları ve "yeterli veri yok" metni için). */
export function isFiltered(query: StatsFilterQuery, keys?: readonly StatsFilterKey[]): boolean {
  return Object.keys(query).some((key) => !keys || (keys as readonly string[]).includes(key));
}

/** Adresteki aralık parametreleri (süzgeçleri kaldıran bağlantı aralığı korur). */
export function rangeSearch(query: StatsQuery): Record<string, string> {
  return {
    ...(query.from ? { [FROM_PARAM]: query.from } : {}),
    ...(query.to ? { [TO_PARAM]: query.to } : {}),
  };
}
