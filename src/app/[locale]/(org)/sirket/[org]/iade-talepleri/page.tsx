import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RefundRequestPages } from '@/features/refund-requests/components/refund-request-pages';
import { REFUND_REQUEST_STATUSES, toRefundRequestRow } from '@/features/refund-requests/model';
import {
  getListOrgRefundRequestsUrl,
  type listOrgRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { mapPage } from '@/lib/api/pages';

export const generateMetadata = companyTitle('refundRequests');

/**
 * Şirketin iade talepleri (WEB-024; `listOrgRefundRequests`, en yeni önce): durum süzgeci (Go'nun değerleri), satırdan
 * ayrıntı. Şirketin bütün üyeleri görür (Q-29); talebi sipariş sayfasından yönetici açar.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, REFUND_REQUEST_STATUSES);
    const filter = status ? { status } : {};
    const [t, tList, first] = await Promise.all([
      getTranslations('refundRequests.buyer'),
      getTranslations('refundRequests'),
      fetchMine<listOrgRefundRequestsResponse>(
        getListOrgRefundRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('listTitle')}</h1>
        <p>{t('listIntro')}</p>
        <FilterNav
          label={tList('list.statusFilter')}
          path={ctx.paths.company.refundRequests}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: tList('list.allStatuses') },
            ...REFUND_REQUEST_STATUSES.map((value) => ({
              value,
              label: tList(`statuses.${value}`),
            })),
          ]}
        />
        <RefundRequestPages
          key={status ?? ''}
          source={{ kind: 'buyer', orgId: ctx.orgId, params: filter }}
          first={mapPage(first, toRefundRequestRow)}
          pageSize={ORG_PAGE_SIZE}
          empty={tList('list.empty')}
        />
      </main>
    );
  });
}
