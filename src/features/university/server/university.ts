import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListUniversitiesUrl,
  type listUniversitiesResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { UniversityCardDTO } from '@/lib/api/generated/model';
import {
  listUniversitiesQueryLimitMax,
  listUniversitiesQueryQMax,
} from '@/lib/api/generated/zod/directory/directory.zod';

/**
 * Üniversite org'unun katalog kaydı (WEB-014; public katalog verisi, kişisel değil). Go org kimliğinden katalog
 * kimliğine doğrudan uç vermiyor (`getOrg` üniversite bloğu taşımıyor, `getUniversity` ve `listClubs?university_id`
 * katalog kimliği istiyor): org adıyla `listUniversities` aranır, `org_id`'si **birebir** eşleşen satır alınır (ad
 * benzerliğine güvenilmez). Bulunmazsa `null`; sayfa "katalog kaydı yok" der. İstek başına bir kez (React `cache`).
 * BE önerisi (ticket): `getOrg` üniversitede `university_id` döndürsün ya da `listUniversities?org_id=`.
 */
export const loadUniversityRecord = cache(
  async (orgId: string, name: string): Promise<UniversityCardDTO | null> => {
    const q = name.trim().slice(0, listUniversitiesQueryQMax);
    if (q.length < 2) return null;
    const page = await fetchMine<listUniversitiesResponse>(
      getListUniversitiesUrl({ q, limit: listUniversitiesQueryLimitMax }),
    );
    return page.items.find((u) => u.org_id === orgId) ?? null;
  },
);
