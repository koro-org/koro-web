import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { SalesListView } from '@/features/sales/components/sales-list';
import { Link } from '@/i18n/navigation';
import {
  getListOrgSalesUrl,
  type listOrgSalesResponse,
} from '@/lib/api/generated/endpoints/orders/orders';
import { ListOrgSalesFulfillmentStatus } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('sales');

const STATUSES = Object.values(ListOrgSalesFulfillmentStatus);

/**
 * Satışlar (`listOrgSales`; WEB-012): satılan kalemler, teslim durumu süzgeci (Go'nun değerleri), teslim eylemleri;
 * satılan kalemlerin iade taleplerine bağlantı (WEB-024).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const fulfillment = enumParam(search, STATUS_PARAM, STATUSES);
    const [t, tRefund, first] = await Promise.all([
      getTranslations('sales'),
      getTranslations('refundRequests.seller'),
      fetchMine<listOrgSalesResponse>(
        getListOrgSalesUrl(ctx.orgId, {
          limit: ORG_PAGE_SIZE,
          ...(fulfillment ? { fulfillment_status: fulfillment } : {}),
        }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>{t('list.intro')}</p>
        <p>
          <Link href={ctx.paths.salesRefundRequests}>{tRefund('salesLink')}</Link>
        </p>
        <FilterNav
          label={t('list.fulfillmentFilter')}
          path={ctx.paths.sales}
          name={STATUS_PARAM}
          current={fulfillment}
          options={[
            { label: t('list.allStatuses') },
            ...STATUSES.map((value) => ({ value, label: t(`fulfillmentStatuses.${value}`) })),
          ]}
        />
        <SalesListView orgId={ctx.orgId} kind={ctx.kind} fulfillment={fulfillment} first={first} />
      </main>
    );
  });
}
