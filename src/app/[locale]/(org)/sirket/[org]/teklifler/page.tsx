import { getLocale, getTranslations } from 'next-intl/server';

import { PanelBant, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, idParam, ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import { OfferingFilter } from '@/features/purchases/components/offering-filter';
import { OfferingListView } from '@/features/purchases/components/offering-list';
import {
  CATEGORY_PARAM,
  OFFERING_SORTS,
  PRICE_PARAM,
  SEARCH_PARAM,
  SERVICE_CATEGORIES,
  SORT_PARAM,
  textParam,
  UNIVERSITY_PARAM,
} from '@/features/purchases/params';
import {
  type browseOfferingsResponse,
  getBrowseOfferingsUrl,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { browseOfferingsQueryQMax } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { parseMoneyInput } from '@/lib/money';

export const generateMetadata = orgTitle('offerings');

/**
 * Paket kataloğu (WEB-013 `browseOfferings` → WEB-114 koro-design `paketler.html`): "Paketler" başlığı, süzgeç
 * (arama, kategori çipleri, en yüksek fiyat, üniversite, sıralama) ve paket kartları. Recruiter'a üstte "Satın alma
 * yöneticilere açık." bandı (kartlar okunur), şirket incelemedeyken onay bandı (sepete ekleme ayrıntıda kapalı).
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
    const universityId = idParam(search, UNIVERSITY_PARAM);
    const priceText = textParam(search, PRICE_PARAM, 20);
    const priceMax = priceText ? parseMoneyInput(priceText) : undefined;
    const filter = {
      ...(q ? { q } : {}),
      ...(category ? { service_category: category } : {}),
      ...(sort ? { sort } : {}),
      ...(universityId ? { university_id: universityId } : {}),
      ...(priceMax ? { price_max_amount: priceMax } : {}),
    };
    const locale = await getLocale();
    const [t, tShell, first, universities] = await Promise.all([
      getTranslations('purchases.catalog'),
      getTranslations('company.insights.onay'),
      fetchMine<browseOfferingsResponse>(
        getBrowseOfferingsUrl({ ...filter, limit: ORG_PAGE_SIZE }),
      ),
      loadUniversityCatalog(locale).catch(() => []),
    ]);
    const path = ctx.paths.offerings;
    const filtered = Boolean(q || category || universityId || priceMax);
    return (
      <main id="main">
        <PanelSayfa genis>
          {!companyAdminHint(ctx.role) ? <PanelBant>{t('recruiterNote')}</PanelBant> : null}
          <PanelBaslik>{t('title')}</PanelBaslik>
          {ctx.org.status === 'pending_review' ? (
            <PanelBant ton="uyari">{tShell('bant')}</PanelBant>
          ) : null}
          <OfferingFilter
            path={path}
            universities={universities}
            values={{
              [SEARCH_PARAM]: q,
              [CATEGORY_PARAM]: category,
              [PRICE_PARAM]: priceMax ? priceText : undefined,
              [UNIVERSITY_PARAM]: universityId,
              [SORT_PARAM]: sort,
            }}
          />
          <OfferingListView
            orgId={ctx.orgId}
            filter={filter}
            first={first}
            filtered={filtered}
            clearHref={path}
          />
        </PanelSayfa>
      </main>
    );
  });
}
