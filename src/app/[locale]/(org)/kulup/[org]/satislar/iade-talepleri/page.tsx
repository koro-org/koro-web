import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RefundRequestPages } from '@/features/refund-requests/components/refund-request-pages';
import { REFUND_REQUEST_STATUSES, toRefundRequestRow } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import {
  getListOrgSalesRefundRequestsUrl,
  type listOrgSalesRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { mapPage } from '@/lib/api/pages';

export const generateMetadata = orgTitle('salesRefundRequests');

/**
 * Satılan kalemlerin iade talepleri (WEB-024; `listOrgSalesRefundRequests`, satıcı görünümü, en yeni önce): durum
 * süzgeci (Go'nun değerleri). Satıcıya alıcının IBAN'ı ve talebi açan kullanıcısı gösterilmez; kararı Koro finans verir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, REFUND_REQUEST_STATUSES);
    const filter = status ? { status } : {};
    const [t, tList, first] = await Promise.all([
      getTranslations('refundRequests.seller'),
      getTranslations('refundRequests'),
      fetchMine<listOrgSalesRefundRequestsResponse>(
        getListOrgSalesRefundRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.sales}>{t('salesBack')}</Link>
        </p>
        <h1>{t('listTitle')}</h1>
        <p>{t('listIntro')}</p>
        <FilterNav
          label={tList('list.statusFilter')}
          path={ctx.paths.salesRefundRequests}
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
          source={{ kind: 'seller', orgId: ctx.orgId, panel: ctx.kind, params: filter }}
          first={mapPage(first, toRefundRequestRow)}
          pageSize={ORG_PAGE_SIZE}
          empty={tList('list.empty')}
        />
      </main>
    );
  });
}
