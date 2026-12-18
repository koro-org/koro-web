import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import type { Locale } from '@/i18n/routing';
import {
  getListCompaniesUrl,
  getListCompanySectorsUrl,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type { CompanySectorList, OrgCardList } from '@/lib/api/generated/model';
import { publicFetch } from '@/lib/api/server';
import { collectPages } from '@/features/public/sitemap';
import { listCompaniesQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { SITEMAP_TAG } from '@/lib/cache-tags';
import { serverEnv } from '@/lib/env';

import type { CompanyFilters } from './filters';
import { type SectorOption, toSectorOptions } from './sectors';
import { type CompanyCardView, toCompanyCardView } from './view';

export type CompanyListPage = { items: CompanyCardView[]; nextCursor?: string };

/**
 * Şirket listesi (`listCompanies`, BE-120): yalnız etkin şirketler (askıdaki/incelemedeki listeye girmez; ayrıntı
 * sayfası askıdakini yine açar). `sort=name`: kulüp listesiyle aynı A–Z düzeni, imleç kararlı ve sayfa yeni şirket
 * eklendikçe kaymaz (Go varsayılanı en yeni önce). Ayrıntı sayfası `loadOrgBySlug` ile.
 *
 * Arama, şehir ve sektör süzgeci de bu uçta (`q`, `city`, `sector_code`; BE-184, BE-243):
 * `searchOrgs?kind=company` askıdaki şirketi de döndürür, kullanılmaz. İmleç süzgece bağlı (Go parmak izi); süzgeç sonraki sayfaya taşındığından aynı kalır.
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
  const mediaOrigin = serverEnv().KORO_PUBLIC_MEDIA_ORIGIN;
  return {
    items: page.items
      .map((item) => toCompanyCardView(item, mediaOrigin))
      .filter((c): c is CompanyCardView => c !== null),
    nextCursor: page.next_cursor || undefined,
  };
}

/**
 * Şirket listesinin şehir çipleri (WEB-112): etkin şirketlerin şehirleri (sıra `rankCities`). Şehir uçta yalnız
 * süzgeç olduğundan (katalog yok) liste dolaşılır; liste ömrüyle aynı etiket, saatlik.
 */
export async function loadCompanyCities(): Promise<(string | undefined)[]> {
  'use cache';
  cacheTag(SITEMAP_TAG);
  cacheLife('hours');
  const items = await collectPages<OrgCardList['items'][number]>((cursor) =>
    getListCompaniesUrl({ sort: 'name', limit: listCompaniesQueryLimitMax, cursor }),
  );
  return items.filter((item) => item.kind === 'company').map((item) => item.city || undefined);
}

/**
 * Sektör kataloğu okurun dilinde (`listCompanySectors`, BE-243; herkese açık, kişisel veri yok): şirket kaydı, şirket
 * profili, şirketler listesi süzgeci. Katalog yalnız backend sürümüyle değişir, saatlik ömür yeter (Go da
 * `max-age=3600` verir).
 */
export async function loadCompanySectors(locale: Locale): Promise<SectorOption[]> {
  'use cache';
  cacheLife('hours');
  const res = await publicFetch<{ data: CompanySectorList }>(getListCompanySectorsUrl());
  return toSectorOptions(res.data.items, locale);
}
