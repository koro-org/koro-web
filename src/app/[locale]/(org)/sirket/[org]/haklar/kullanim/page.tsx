import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { UsageListView } from '@/features/entitlements/components/entitlement-list';
import { ENTITLEMENT_FEATURES, FEATURE_PARAM } from '@/features/entitlements/params';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementUsagesUrl,
  type listOrgEntitlementUsagesResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';

export const generateMetadata = companyTitle('usages');

/**
 * Hak kullanım geçmişi (WEB-013; `listOrgEntitlementUsages`): harcama (+) ve iade (−) kayıtları. Kimin harcadığı
 * (`actor_user_id`) yalnız platform/finans yöneticisine döner; panel göstermez.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const feature = enumParam(await searchParams, FEATURE_PARAM, ENTITLEMENT_FEATURES);
    const filter = feature ? { feature } : {};
    const [t, first] = await Promise.all([
      getTranslations('entitlements'),
      fetchMine<listOrgEntitlementUsagesResponse>(
        getListOrgEntitlementUsagesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.entitlements}>{t('back')}</Link>
        </p>
        <h1>{t('usage.title')}</h1>
        <FilterNav
          label={t('featureFilter')}
          path={ctx.paths.company.usages}
          name={FEATURE_PARAM}
          current={feature}
          options={[
            { label: t('allFeatures') },
            ...ENTITLEMENT_FEATURES.map((value) => ({ value, label: t(`features.${value}`) })),
          ]}
        />
        <UsageListView orgId={ctx.orgId} filter={filter} first={first} />
      </main>
    );
  });
}
