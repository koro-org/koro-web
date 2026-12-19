import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { idParam, ORDER_PARAM } from '@/features/admin/finance/model';
import { PaymentListView } from '@/features/admin/finance/payments/components/payment-list';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListPaymentsResponse,
  getAdminListPaymentsUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import { type AdminListPaymentsParams, AdminListPaymentsStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('payments');

const STATUSES = Object.values(AdminListPaymentsStatus);

/** Ödemeler (WEB-017; `adminListPayments`): durum süzgeci; sipariş süzgeci yalnız kimlik (sipariş sayfasından). */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const orderId = idParam(search, ORDER_PARAM);
    const query: AdminListPaymentsParams = {
      ...(status ? { status } : {}),
      ...(orderId ? { order_id: orderId } : {}),
    };
    const [t, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.payments'),
      getTranslations('admin.finance.payments.statuses'),
      fetchMine<adminListPaymentsResponse>(
        getAdminListPaymentsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        {orderId ? <p>{t('filtered')}</p> : null}
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.payments}
          name={STATUS_PARAM}
          current={status}
          query={{ [STATUS_PARAM]: status, [ORDER_PARAM]: orderId }}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <PaymentListView key={JSON.stringify(query)} params={query} first={list} />
      </AdminPage>
    );
  });
}
