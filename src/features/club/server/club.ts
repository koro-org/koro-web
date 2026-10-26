import 'server-only';

import { cache } from 'react';

import { fetchMineVersioned } from '@/features/me/server/fetch';
import {
  type getClubResponse,
  getGetClubUrl,
} from '@/lib/api/generated/endpoints/directory/directory';

/**
 * Kulüp kartı (`getClub`, oturumla ve önbelleksiz: panel güncel veriyi görür; public sayfa kendi önbellekli okumasını
 * yapar) + ETag (= `updateClub`'ın `If-Match`'i). İstek başına bir kez. Kulübün üniversitesi etkinliğin "üniversite"
 * görünürlüğünün kimliğidir.
 */
export const loadClub = cache(async (clubId: string) =>
  fetchMineVersioned<getClubResponse>(getGetClubUrl(clubId)),
);
