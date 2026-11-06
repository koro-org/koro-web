import { enumParam } from '@/features/org/list';
import {
  CATEGORY_PARAM,
  CLAIMED_PARAM,
  compactFilters,
  filterText,
  filterUuid,
  SEARCH_MIN_LENGTH,
  SEARCH_PARAM,
  type SearchParams,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import type { ListClubsParams } from '@/lib/api/generated/model';
import {
  listClubsQueryQMax,
  ListClubsQueryParams,
} from '@/lib/api/generated/zod/directory/directory.zod';

export const CLUB_CATEGORIES = ListClubsQueryParams.shape.category.unwrap().options;
export const CLUB_CLAIMED = ListClubsQueryParams.shape.claimed.unwrap().options;

export const CLUB_FILTER_PARAMS = {
  q: SEARCH_PARAM,
  university_id: UNIVERSITY_PARAM,
  category: CATEGORY_PARAM,
  claimed: CLAIMED_PARAM,
} as const;

export type ClubFilters = Pick<ListClubsParams, 'q' | 'university_id' | 'category' | 'claimed'>;

export function readClubFilters(search: SearchParams): ClubFilters {
  return compactFilters({
    q: filterText(search, SEARCH_PARAM, { min: SEARCH_MIN_LENGTH, max: listClubsQueryQMax }),
    university_id: filterUuid(search, UNIVERSITY_PARAM),
    category: enumParam(search, CATEGORY_PARAM, CLUB_CATEGORIES),
    claimed: enumParam(search, CLAIMED_PARAM, CLUB_CLAIMED),
  });
}
