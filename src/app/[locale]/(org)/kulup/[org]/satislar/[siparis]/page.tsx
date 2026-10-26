import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { SellerOrder } from '@/features/sales/components/seller-order';
import { getGetOrderUrl, type getOrderResponse } from '@/lib/api/generated/endpoints/orders/orders';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('sale');

/**
 * Sipariş ayrıntısı, satıcı görünümü (`getOrder`; WEB-012; 03 k26). Go satıcıya yalnız kendi kalemlerini ve alıcı
 * unvanını verir; kişi birden çok satıcı org'u yönetiyorsa bu panel yalnız yoldaki org'un kalemlerini gösterir. Bu
 * org'un kalemi yoksa 404 (adres tutarlılığı; yetki Go'da).
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const [t, order] = await Promise.all([
      getTranslations('sales'),
      fetchMine<getOrderResponse>(getGetOrderUrl(siparis), { missing: [404] }),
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
      </main>
    );
  });
}
