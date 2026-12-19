import {
  DATE_PARAM,
  type DatePreset,
  datePresetRange,
  isDatePreset,
} from '@/components/koro/dates';
import { enumParam } from '@/features/org/list';
import {
  CATEGORY_PARAM,
  CITY_PARAM,
  CLUB_PARAM,
  compactFilters,
  filterDay,
  filterText,
  filterUuid,
  FORMAT_PARAM,
  FROM_PARAM,
  orderedDays,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  type SearchParams,
  TO_PARAM,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import type { ListEventsParams } from '@/lib/api/generated/model';
import {
  listEventsQueryCityMax,
  listEventsQueryQMax,
  ListEventsQueryParams,
} from '@/lib/api/generated/zod/events/events.zod';

export const EVENT_CATEGORIES = ListEventsQueryParams.shape.category.unwrap().options;
export const EVENT_FORMATS = ListEventsQueryParams.shape.format.unwrap().options;

/** Alan → adres parametresi. Alan adları Go'nunki; `club` kulüp adı (`loadEventAgenda` org kimliğine çevirir). */
export const EVENT_FILTER_PARAMS = {
  q: SEARCH_PARAM,
  category: CATEGORY_PARAM,
  format: FORMAT_PARAM,
  city: CITY_PARAM,
  university_id: UNIVERSITY_PARAM,
  club: CLUB_PARAM,
  starts_from: FROM_PARAM,
  starts_to: TO_PARAM,
} as const;

export type EventFilters = Pick<
  ListEventsParams,
  'q' | 'category' | 'format' | 'city' | 'starts_from' | 'starts_to'
> & { university_id?: string; club?: string };

/** Liste adresinin bütün filtre parametreleri (noindex kararı ve "temizle" için): alanlar + tarih çipi. */
export const EVENT_LIST_PARAMS = [...Object.values(EVENT_FILTER_PARAMS), DATE_PARAM] as const;

export function readEventFilters(search: SearchParams): EventFilters {
  const { from, to } = orderedDays(filterDay(search, FROM_PARAM), filterDay(search, TO_PARAM));
  return compactFilters({
    q: filterText(search, SEARCH_PARAM, { min: SEARCH_MIN_LENGTH, max: listEventsQueryQMax }),
    category: enumParam(search, CATEGORY_PARAM, EVENT_CATEGORIES),
    format: enumParam(search, FORMAT_PARAM, EVENT_FORMATS),
    city: filterText(search, CITY_PARAM, { max: listEventsQueryCityMax }),
    university_id: filterUuid(search, UNIVERSITY_PARAM),
    club: filterText(search, CLUB_PARAM, { min: SEARCH_MIN_LENGTH, max: listEventsQueryQMax }),
    starts_from: from,
    starts_to: to,
  });
}

/** Adresteki geçerli tarih çipi (`?tarih=bu-hafta`); bilinmeyen değer yok sayılır. */
export function readDatePreset(search: SearchParams): DatePreset | undefined {
  const raw = search[DATE_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isDatePreset(value) ? value : undefined;
}

/**
 * Pencerede ya da JS'siz formda seçilen geçerli gün, önceki gizli tarih çipinin yerini alır.
 * Gün girilmemişse çip aralığı istek anında Türkiye saatinde çözülür.
 */
export function readEventListFilters(
  search: SearchParams,
  now: Date | number,
  timeZone: string,
): { filters: EventFilters; preset?: DatePreset } {
  const filters = readEventFilters(search);
  if (filters.starts_from || filters.starts_to) return { filters };
  const preset = readDatePreset(search);
  if (!preset) return { filters };
  const { from, to } = datePresetRange(preset, now, timeZone);
  return { filters: { ...filters, starts_from: from, starts_to: to }, preset };
}
