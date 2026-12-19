import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { idParam, ORG_PARAM } from '@/features/admin/finance/model';
import { OrderListView, OrderLookup } from '@/features/admin/finance/orders/components/order-list';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListOrdersResponse,
  getAdminListOrdersUrl,
} from '@/lib/api/generated/endpoints/orders/orders';
import { type AdminListOrdersParams, AdminListOrdersStatusItem } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financeOrders');

const STATUSES = Object.values(AdminListOrdersStatusItem);

/**
 * Siparişler (WEB-017; `adminListOrders`): durum süzgeci ve alıcı şirket (kimlik) süzgeci adreste; referans koduyla
 * arama bellekte (`OrderLookup`).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const orgId = idParam(search, ORG_PARAM);
    const query: AdminListOrdersParams = {
      ...(status ? { status: [status] } : {}),
      ...(orgId ? { org_id: orgId } : {}),
    };
    const [t, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.orders'),
      getTranslations('purchases.orderStatuses'),
      fetchMine<adminListOrdersResponse>(
        getAdminListOrdersUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = { [STATUS_PARAM]: status, [ORG_PARAM]: orgId };
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        list={{ path: ADMIN_PATHS.finance.orders, query: current }}
      >
        {orgId ? <p>{t('filtered')}</p> : null}
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.orders}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <OrderListView key={JSON.stringify(query)} params={query} first={list} />
        <OrderLookup />
      </AdminPage>
    );
  });
}
