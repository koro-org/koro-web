import { getTranslations } from 'next-intl/server';

import { orgTitle } from '@/features/org/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CartLink } from '@/features/purchases/components/cart-link';
import { OfferingListView } from '@/features/purchases/components/offering-list';
import { QueryForm } from '@/features/purchases/components/query-form';
import {
  CATEGORY_PARAM,
  OFFERING_SORTS,
  SEARCH_PARAM,
  SERVICE_CATEGORIES,
  SORT_PARAM,
  textParam,
} from '@/features/purchases/params';
import {
  type browseOfferingsResponse,
  getBrowseOfferingsUrl,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { browseOfferingsQueryQMax } from '@/lib/api/generated/zod/catalog/catalog.zod';

export const generateMetadata = orgTitle('offerings');

/**
 * Teklif kataloğu (WEB-013; `browseOfferings`): satıştaki sponsorluk/stant/keşif erişimi … paketleri. Süzgeçler Go'nun
 * kategori/sıralama değerleri ve başlık araması (kişisel veri değil); adreste tutulur.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const q = textParam(search, SEARCH_PARAM, browseOfferingsQueryQMax);
    const category = enumParam(search, CATEGORY_PARAM, SERVICE_CATEGORIES);
    const sort = enumParam(search, SORT_PARAM, OFFERING_SORTS);
    const filter = {
      ...(q ? { q } : {}),
      ...(category ? { service_category: category } : {}),
      ...(sort ? { sort } : {}),
    };
    const [t, tCat, first] = await Promise.all([
      getTranslations('purchases.catalog'),
      getTranslations('purchases.categories'),
      fetchMine<browseOfferingsResponse>(
        getBrowseOfferingsUrl({ ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const path = ctx.paths.offerings;
    const query = { [SEARCH_PARAM]: q, [CATEGORY_PARAM]: category, [SORT_PARAM]: sort };
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <CartLink orgId={ctx.orgId} userId={ctx.userId} />
        <QueryForm
          path={path}
          name={SEARCH_PARAM}
          current={q}
          query={query}
          maxLength={browseOfferingsQueryQMax}
        />
        <FilterNav
          label={t('categoryFilter')}
          path={path}
          name={CATEGORY_PARAM}
          current={category}
          query={query}
          options={[
            { label: t('allCategories') },
            ...SERVICE_CATEGORIES.map((value) => ({ value, label: tCat(value) })),
          ]}
        />
        <FilterNav
          label={t('sortLabel')}
          path={path}
          name={SORT_PARAM}
          current={sort}
          query={query}
          options={OFFERING_SORTS.map((value) => ({ value, label: t(`sorts.${value}`) }))}
        />
        <OfferingListView orgId={ctx.orgId} filter={filter} first={first} />
      </main>
    );
  });
}
