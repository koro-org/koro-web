import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getSearchOrgsUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgCardList } from '@/lib/api/generated/model';
import { SITEMAP_TAG } from '@/lib/cache-tags';

import { type CompanyCardView, toCompanyCardView } from './view';

export type CompanyListPage = { items: CompanyCardView[]; nextCursor?: string };

/**
 * Şirket listesi. Go'da public `GET /companies` listesi yok (yalnız POST); `searchOrgs?kind=company` kullanılır
 * (hız sınıfı `search`; önbellek bu yüzden önemli). Ayrıntı sayfası `loadOrgBySlug` ile.
 */
export async function loadCompanyList(
  cursor?: string,
  limit = 25,
): Promise<CompanyListPage | null> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const page = await fetchPublic<OrgCardList>(
    getSearchOrgsUrl({ kind: 'company', sort: 'name', limit, cursor }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  return {
    items: page.items.map(toCompanyCardView).filter((c): c is CompanyCardView => c !== null),
    nextCursor: page.next_cursor || undefined,
  };
}
