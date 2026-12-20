import { CITY_PARAM, filterText, type SearchParams } from '@/features/public/list-filters';
import type { ListUniversitiesParams } from '@/lib/api/generated/model';
import { listUniversitiesQueryCityMax } from '@/lib/api/generated/zod/directory/directory.zod';

/**
 * Üniversite listesinin şehir ve tür süzgeci (koro-design S1 B8, WEB-112). Adreste Türkçe: `?sehir=İstanbul` (Go'nun
 * şehir adı), `?tur=devlet|vakif|diger` (Go `state`/`foundation`/`other`; v1.2 F1 "Diğer", WEB-172).
 * Bilinmeyen değer yok sayılır (Go'nun reddedeceği değer listeyi 404'e düşürmesin).
 */
export const UNIVERSITY_TYPE_PARAM = 'tur';
export const UNIVERSITY_FILTER_PARAMS = [CITY_PARAM, UNIVERSITY_TYPE_PARAM] as const;

export const UNIVERSITY_TYPES = {
  devlet: 'state',
  vakif: 'foundation',
  diger: 'other',
} as const satisfies Record<string, NonNullable<ListUniversitiesParams['type']>>;
export type UniversityTypeSlug = keyof typeof UNIVERSITY_TYPES;

export type UniversityListFilters = Pick<ListUniversitiesParams, 'city' | 'type'>;

export type UniversityFilterState = {
  city?: string;
  type?: UniversityTypeSlug;
};

export function readUniversityFilters(search: SearchParams): UniversityFilterState {
  const raw = search[UNIVERSITY_TYPE_PARAM];
  const type = Array.isArray(raw) ? raw[0] : raw;
  const city = filterText(search, CITY_PARAM, { max: listUniversitiesQueryCityMax });
  return {
    ...(city ? { city } : {}),
    ...(type && type in UNIVERSITY_TYPES ? { type: type as UniversityTypeSlug } : {}),
  };
}

/** Go'ya giden süzgeç (alan sırası sabit: önbellek anahtarı). */
export function toListFilters(state: UniversityFilterState): UniversityListFilters {
  return {
    ...(state.city ? { city: state.city } : {}),
    ...(state.type ? { type: UNIVERSITY_TYPES[state.type] } : {}),
  };
}
