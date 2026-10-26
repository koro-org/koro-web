import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { EntitlementAvailability } from '@/features/entitlements/components/availability';
import { EntitlementListView } from '@/features/entitlements/components/entitlement-list';
import {
  ENTITLEMENT_FEATURES,
  ENTITLEMENT_STATUSES,
  FEATURE_PARAM,
} from '@/features/entitlements/params';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';

export const generateMetadata = companyTitle('entitlements');

/**
 * Şirketin hakları (WEB-013; `listOrgEntitlements`): kullanılabilir özet + haklar (özellik/durum süzgeci). Haklar
 * satın alınan tekliflerden (ya da platformun tanımından) gelir; kullanım geçmişi ayrı sayfada.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const feature = enumParam(search, FEATURE_PARAM, ENTITLEMENT_FEATURES);
    const status = enumParam(search, STATUS_PARAM, ENTITLEMENT_STATUSES);
    const filter = { ...(feature ? { feature } : {}), ...(status ? { status } : {}) };
    const [t, first] = await Promise.all([
      getTranslations('entitlements'),
      fetchMine<listOrgEntitlementsResponse>(
        getListOrgEntitlementsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const path = ctx.paths.company.entitlements;
    const query = { [FEATURE_PARAM]: feature, [STATUS_PARAM]: status };
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <EntitlementAvailability available={first.available} />
        <p>
          <Link href={ctx.paths.company.usages}>{t('usageLink')}</Link> ·{' '}
          <Link href={ctx.paths.offerings}>{t('buyLink')}</Link>
        </p>
        <FilterNav
          label={t('featureFilter')}
          path={path}
          name={FEATURE_PARAM}
          current={feature}
          query={query}
          options={[
            { label: t('allFeatures') },
            ...ENTITLEMENT_FEATURES.map((value) => ({ value, label: t(`features.${value}`) })),
          ]}
        />
        <FilterNav
          label={t('statusFilter')}
          path={path}
          name={STATUS_PARAM}
          current={status}
          query={query}
          options={[
            { label: t('allStatuses') },
            ...ENTITLEMENT_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <EntitlementListView
          orgId={ctx.orgId}
          filter={filter}
          first={{ items: first.items, next_cursor: first.next_cursor }}
        />
      </main>
    );
  });
}
