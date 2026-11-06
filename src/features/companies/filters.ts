import {
  CITY_PARAM,
  compactFilters,
  filterText,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  type SearchParams,
} from '@/features/public/list-filters';
import type { ListCompaniesParams } from '@/lib/api/generated/model';
import {
  listCompaniesQueryCityMax,
  listCompaniesQueryQMax,
} from '@/lib/api/generated/zod/orgs/orgs.zod';

export const COMPANY_FILTER_PARAMS = { q: SEARCH_PARAM, city: CITY_PARAM } as const;

export type CompanyFilters = Pick<ListCompaniesParams, 'q' | 'city'>;

export function readCompanyFilters(search: SearchParams): CompanyFilters {
  return compactFilters({
    q: filterText(search, SEARCH_PARAM, { min: SEARCH_MIN_LENGTH, max: listCompaniesQueryQMax }),
    city: filterText(search, CITY_PARAM, { max: listCompaniesQueryCityMax }),
  });
}
