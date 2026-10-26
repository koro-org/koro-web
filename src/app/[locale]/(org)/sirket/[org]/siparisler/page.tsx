import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OrderListView } from '@/features/purchases/components/order-list';
import { ORDER_STATUSES } from '@/features/purchases/params';
import {
  getListOrgOrdersUrl,
  type listOrgOrdersResponse,
} from '@/lib/api/generated/endpoints/orders/orders';

export const generateMetadata = companyTitle('orders');

/** Şirketin siparişleri (WEB-013; `listOrgOrders`, alıcı görünümü), duruma göre süzgeç. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, ORDER_STATUSES);
    const filter = status ? { status } : {};
    const [t, tStatus, first] = await Promise.all([
      getTranslations('purchases.orders'),
      getTranslations('purchases.orderStatuses'),
      fetchMine<listOrgOrdersResponse>(
        getListOrgOrdersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <FilterNav
          label={t('statusFilter')}
          path={ctx.paths.company.orders}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('allStatuses') },
            ...ORDER_STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <OrderListView orgId={ctx.orgId} filter={filter} first={first} />
      </main>
    );
  });
}
