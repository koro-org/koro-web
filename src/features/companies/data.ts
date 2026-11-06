import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getListCompaniesUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgCardList } from '@/lib/api/generated/model';
import { SITEMAP_TAG } from '@/lib/cache-tags';

import type { CompanyFilters } from './filters';
import { type CompanyCardView, toCompanyCardView } from './view';

export type CompanyListPage = { items: CompanyCardView[]; nextCursor?: string };

/**
 * Şirket listesi (`listCompanies`, BE-120): yalnız etkin şirketler (askıdaki/incelemedeki listeye girmez; ayrıntı
 * sayfası askıdakini yine açar). `sort=name`: kulüp listesiyle aynı A–Z düzeni, imleç kararlı ve sayfa yeni şirket
 * eklendikçe kaymaz (Go varsayılanı en yeni önce). Ayrıntı sayfası `loadOrgBySlug` ile.
 *
 * Arama ve şehir süzgeci de bu uçta (`q`, `city`; BE-184, WEB-077): `searchOrgs?kind=company` askıdaki şirketi de
 * döndürür, kullanılmaz. İmleç süzgece bağlı (Go parmak izi); süzgeç sonraki sayfaya taşındığından aynı kalır.
 */
export async function loadCompanyList(
  cursor?: string,
  limit = 25,
  filters: CompanyFilters = {},
): Promise<CompanyListPage | null> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const page = await fetchPublic<OrgCardList>(
    getListCompaniesUrl({ ...filters, sort: 'name', limit, cursor }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  return {
    items: page.items.map(toCompanyCardView).filter((c): c is CompanyCardView => c !== null),
    nextCursor: page.next_cursor || undefined,
  };
}
