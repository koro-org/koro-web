import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getListCompaniesUrl, getSearchOrgsUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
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
 * Arama ve şehir süzgeci `listCompanies`'te yok: süzgeçli liste `searchOrgs?kind=company` (WEB-069; sitemap'in de
 * okuduğu uç). O uç askıdaki şirketi de döndürür, kart durum taşımadığından web eleyemez. İmleç ucuna özgü (Go parmak
 * izi); süzgeç sonraki sayfaya taşındığından aynı uçta kalır.
 */
export async function loadCompanyList(
  cursor?: string,
  limit = 25,
  filters: CompanyFilters = {},
): Promise<CompanyListPage | null> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('minutes');
  const url =
    filters.q || filters.city
      ? getSearchOrgsUrl({ ...filters, kind: 'company', sort: 'name', limit, cursor })
      : getListCompaniesUrl({ sort: 'name', limit, cursor });
  const page = await fetchPublic<OrgCardList>(url, { missing: LIST_MISSING });
  if (!page) return null;
  return {
    items: page.items.map(toCompanyCardView).filter((c): c is CompanyCardView => c !== null),
    nextCursor: page.next_cursor || undefined,
  };
}
