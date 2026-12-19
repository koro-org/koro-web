import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { idParam, ORDER_PARAM } from '@/features/admin/finance/model';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { RefundRequestPages } from '@/features/refund-requests/components/refund-request-pages';
import { REFUND_REQUEST_STATUSES, toRefundRequestRow } from '@/features/refund-requests/model';
import {
  type adminListRefundRequestsResponse,
  getAdminListRefundRequestsUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { AdminListRefundRequestsParams } from '@/lib/api/generated/model';
import { mapPage } from '@/lib/api/pages';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('refundRequests');

/**
 * Alıcı iade talepleri kuyruğu (WEB-024; BE-132 `adminListRefundRequests`, en eski önce; 03 §5.16
 * `payments.refund_request.list_admin`, pad + fin). Varsayılan karar bekleyenler (`pending=true`: open + in_review;
 * sipariş süzgecinde siparişin bütün talepleri); durum süzgeci Go'nun değerleri, sipariş süzgeci yalnız kimlik (adreste
 * tutar, ad, IBAN yok). Satır açıklama ve IBAN
 * taşımaz; karar ayrıntı sayfasında.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, REFUND_REQUEST_STATUSES);
    const orderId = idParam(search, ORDER_PARAM);
    // Süzgeçsiz kuyruk karar bekleyenlerdir; siparişle süzülünce siparişin bütün talepleri.
    const query: AdminListRefundRequestsParams = {
      ...(status ? { status: [status] } : orderId ? {} : { pending: true }),
      ...(orderId ? { order_id: orderId } : {}),
    };
    const [t, tList, first] = await Promise.all([
      getTranslations('admin.finance.refundRequests'),
      getTranslations('refundRequests'),
      fetchMine<adminListRefundRequestsResponse>(
        getAdminListRefundRequestsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        {orderId ? <p>{t('filtered')}</p> : null}
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.refundRequests}
          name={STATUS_PARAM}
          current={status}
          query={{ [STATUS_PARAM]: status, [ORDER_PARAM]: orderId }}
          options={[
            { label: orderId ? t('allStatuses') : t('pending') },
            ...REFUND_REQUEST_STATUSES.map((value) => ({
              value,
              label: tList(`statuses.${value}`),
            })),
          ]}
        />
        <RefundRequestPages
          key={JSON.stringify(query)}
          source={{ kind: 'staff', params: query }}
          first={mapPage(first, toRefundRequestRow)}
          pageSize={ADMIN_PAGE_SIZE}
          empty={t(query.pending ? 'emptyPending' : 'empty')}
        />
      </AdminPage>
    );
  });
}
