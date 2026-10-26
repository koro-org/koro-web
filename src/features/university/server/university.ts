import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListUniversitiesUrl,
  type listUniversitiesResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import type { UniversityCardDTO } from '@/lib/api/generated/model';

/**
 * Üniversite org'unun katalog kaydı (WEB-014; public katalog verisi, kişisel değil): `listUniversities?org_id=`
 * (BE-127; en çok bir öğe). `org_id`'si birebir eşleşmeyen satır alınmaz. Bulunmazsa `null`; sayfa "katalog kaydı yok"
 * der. İstek başına bir kez (React `cache`).
 */
export const loadUniversityRecord = cache(
  async (orgId: string): Promise<UniversityCardDTO | null> => {
    const page = await fetchMine<listUniversitiesResponse>(
      getListUniversitiesUrl({ org_id: orgId, limit: 1 }),
    );
    return page.items.find((u) => u.org_id === orgId) ?? null;
  },
);
