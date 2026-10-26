import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RefundRequestRows } from '@/features/refund-requests/components/refund-request-summary';
import { toRefundRequestRow } from '@/features/refund-requests/model';
import { SellerOrder } from '@/features/sales/components/seller-order';
import { Link } from '@/i18n/navigation';
import { getGetOrderUrl, type getOrderResponse } from '@/lib/api/generated/endpoints/orders/orders';
import {
  getListOrgSalesRefundRequestsUrl,
  type listOrgSalesRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('sale');

/**
 * Sipariş ayrıntısı, satıcı görünümü (`getOrder`; WEB-012; 03 k26). Go satıcıya yalnız kendi kalemlerini ve alıcı
 * unvanını verir; kişi birden çok satıcı org'u yönetiyorsa bu panel yalnız yoldaki org'un kalemlerini gösterir. Bu
 * org'un kalemi yoksa 404 (adres tutarlılığı; yetki Go'da). Siparişin bu org'un kalemlerine açılmış iade talepleri
 * altta (`listOrgSalesRefundRequests?order_id`, WEB-024; liste okunamazsa bölüm gösterilmez).
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const [t, tRefund, order, refunds] = await Promise.all([
      getTranslations('sales'),
      getTranslations('refundRequests.seller'),
      fetchMine<getOrderResponse>(getGetOrderUrl(siparis), { missing: [404] }),
      fetchMine<listOrgSalesRefundRequestsResponse>(
        getListOrgSalesRefundRequestsUrl(ctx.orgId, { order_id: siparis, limit: ORG_PAGE_SIZE }),
        { missing: [403] },
      ),
    ]);
    const lines = order?.lines.filter((line) => line.seller.org_id === ctx.orgId) ?? [];
    if (!order || lines.length === 0) notFound();
    return (
      <main id="main">
        <h1>{t('order.title', { orderNo: order.order_no })}</h1>
        <p>{t('order.intro')}</p>
        <SellerOrder
          orgId={ctx.orgId}
          order={{
            order_no: order.order_no,
            status: order.status,
            buyer_title: order.buyer_title,
            placed_at: order.placed_at,
            paid_at: order.paid_at,
            completed_at: order.completed_at,
            cancelled_at: order.cancelled_at,
            currency: order.currency,
            ...(order.model_code ? { model_code: order.model_code } : {}),
          }}
          lines={lines}
        />
        {refunds ? (
          <section aria-labelledby="sale-refund-requests-title">
            <h2 id="sale-refund-requests-title">{tRefund('orderSection')}</h2>
            <RefundRequestRows
              rows={refunds.items.map(toRefundRequestRow)}
              hrefOf={ctx.paths.salesRefundRequest}
              viewer="seller"
              empty={tRefund('noOrderRequests')}
            />
            {refunds.next_cursor ? (
              <p>
                <Link href={ctx.paths.salesRefundRequests}>{tRefund('allLink')}</Link>
              </p>
            ) : null}
          </section>
        ) : null}
      </main>
    );
  });
}
