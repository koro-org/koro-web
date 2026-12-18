import { enumParam } from '@/features/org/list';
import {
  CITY_PARAM,
  compactFilters,
  filterText,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  SECTOR_PARAM,
  type SearchParams,
} from '@/features/public/list-filters';
import type { ListCompaniesParams } from '@/lib/api/generated/model';
import {
  listCompaniesQueryCityMax,
  listCompaniesQueryQMax,
} from '@/lib/api/generated/zod/orgs/orgs.zod';

export const COMPANY_FILTER_PARAMS = {
  q: SEARCH_PARAM,
  city: CITY_PARAM,
  sector_code: SECTOR_PARAM,
} as const;

export type CompanyFilters = Pick<ListCompaniesParams, 'q' | 'city' | 'sector_code'>;

/** Katalogda (`sectorCodes`) olmayan sektör yok sayılır: Go 422 döner, liste 404'e düşerdi. */
export function readCompanyFilters(
  search: SearchParams,
  sectorCodes: readonly string[],
): CompanyFilters {
  return compactFilters({
    q: filterText(search, SEARCH_PARAM, { min: SEARCH_MIN_LENGTH, max: listCompaniesQueryQMax }),
    city: filterText(search, CITY_PARAM, { max: listCompaniesQueryCityMax }),
    sector_code: enumParam(search, SECTOR_PARAM, sectorCodes),
  });
}
