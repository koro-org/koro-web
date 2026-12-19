import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { LinkRow } from '@/components/ui/link-row';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { FilterNote } from '@/features/org/components/filter-note';
import {
  enumParam,
  EVENT_PARAM,
  filterQuery,
  idParam,
  ORG_PAGE_SIZE,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { sellerManagerHint } from '@/features/org/roles';
import type { OrgContext } from '@/features/org/server/context';
import { RefundRequestRows } from '@/features/refund-requests/components/refund-request-summary';
import { toRefundRequestRow } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import {
  getGetOrderUrl,
  getListOrgSalesUrl,
  type getOrderResponse,
  type listOrgSalesResponse,
} from '@/lib/api/generated/endpoints/orders/orders';
import {
  getListOrgSalesRefundRequestsUrl,
  type listOrgSalesRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { ListOrgSalesFulfillmentStatus } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';

import { SalesListView } from '../components/sales-list';
import { SellerOrder } from '../components/seller-order';

/**
 * Satıcı org'un satış sayfaları (WEB-012/024; kulüp ve üniversite panelleri ortak, WEB-031). Bileşen değil işlevdir:
 * okumalar sayfanın `guardOrgPage`'i içinde beklenir. Teslim işareti ve kanıt indirme yalnız `sellerManagerHint`'te
 * (kariyer merkezi kalemleri ve sipariş satıcı görünümünü okur, teslim eylemi yok; 03 §5.15 k-cs).
 */

const STATUSES = Object.values(ListOrgSalesFulfillmentStatus);

/**
 * Satışlar (`listOrgSales`): satılan kalemler, teslim durumu süzgeci (Go'nun değerleri), teslim eylemleri; satılan
 * kalemlerin iade taleplerine bağlantı (WEB-024). Etkinlik süzgeci (BE-199, WEB-086) kulüp istatistiklerinin seçili
 * etkinliğinden gelir (`?etkinlik=<id>`, notla kaldırılır); teslim sekmeleri onu korur, devam sayfaları aynı süzgeçle.
 */
export async function renderSellerSales(ctx: OrgContext, search: SearchParams): Promise<ReactNode> {
  const fulfillment = enumParam(search, STATUS_PARAM, STATUSES);
  const eventId = idParam(search, EVENT_PARAM);
  const query = { [STATUS_PARAM]: fulfillment, [EVENT_PARAM]: eventId };
  const [t, tRefund, first] = await Promise.all([
    getTranslations('sales'),
    getTranslations('refundRequests.seller'),
    fetchMine<listOrgSalesResponse>(
      getListOrgSalesUrl(ctx.orgId, {
        limit: ORG_PAGE_SIZE,
        ...(fulfillment ? { fulfillment_status: fulfillment } : {}),
        ...(eventId ? { event_id: eventId } : {}),
      }),
    ),
  ]);
  return (
    <KurumListeSayfasi>
      <PanelBaslik
        sag={
          <Link
            className={buttonVariants({ variant: 'outline' })}
            href={ctx.paths.salesRefundRequests}
          >
            {tRefund('salesLink')}
          </Link>
        }
      >
        {t('list.title')}
      </PanelBaslik>
      <Ikincil>{t('list.intro')}</Ikincil>
      {eventId ? (
        <FilterNote
          clearLabel={t('list.eventFilterClear')}
          clear={{ pathname: ctx.paths.sales, query: filterQuery(query, EVENT_PARAM, undefined) }}
        >
          {t('list.eventFilter')}
        </FilterNote>
      ) : null}
      <FilterNav
        label={t('list.fulfillmentFilter')}
        path={ctx.paths.sales}
        name={STATUS_PARAM}
        current={fulfillment}
        query={query}
        options={[
          { label: t('list.allStatuses') },
          ...STATUSES.map((value) => ({ value, label: t(`fulfillmentStatuses.${value}`) })),
        ]}
      />
      <SalesListView
        orgId={ctx.orgId}
        kind={ctx.kind}
        fulfillment={fulfillment}
        eventId={eventId}
        first={first}
        delivery={sellerManagerHint(ctx.role)}
      />
    </KurumListeSayfasi>
  );
}

/**
 * Sipariş ayrıntısı, satıcı görünümü (`getOrder`; 03 k26). Go satıcıya yalnız kendi kalemlerini ve alıcı unvanını
 * verir; kişi birden çok satıcı org'u yönetiyorsa bu panel yalnız yoldaki org'un kalemlerini gösterir. Bu org'un kalemi
 * yoksa 404 (adres tutarlılığı; yetki Go'da). Siparişin bu org'un kalemlerine açılmış iade talepleri altta
 * (`listOrgSalesRefundRequests?order_id`, WEB-024; liste okunamazsa bölüm gösterilmez).
 */
export async function renderSellerSale(ctx: OrgContext, orderId: string): Promise<ReactNode> {
  if (!isUuid(orderId)) notFound();
  const [t, tRefund, order, refunds] = await Promise.all([
    getTranslations('sales'),
    getTranslations('refundRequests.seller'),
    fetchMine<getOrderResponse>(getGetOrderUrl(orderId), { missing: [404] }),
    fetchMine<listOrgSalesRefundRequestsResponse>(
      getListOrgSalesRefundRequestsUrl(ctx.orgId, { order_id: orderId, limit: ORG_PAGE_SIZE }),
      { missing: [403] },
    ),
  ]);
  const lines = order?.lines.filter((line) => line.seller.org_id === ctx.orgId) ?? [];
  if (!order || lines.length === 0) notFound();
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('order.title', { orderNo: order.order_no })}</PanelBaslik>
        <Ikincil>{t('order.intro')}</Ikincil>
        <SellerOrder
          orgId={ctx.orgId}
          order={{
            order_no: order.order_no,
            // Satıcı görünümünde Go `status`'u da `seller_status` ile aynı verir (BE-141); alan şemada isteğe bağlı.
            seller_status: order.seller_status ?? order.status,
            buyer_title: order.buyer_title,
            placed_at: order.placed_at,
            paid_at: order.paid_at,
            completed_at: order.completed_at,
            cancelled_at: order.cancelled_at,
            currency: order.currency,
            ...(order.model_code ? { model_code: order.model_code } : {}),
          }}
          lines={lines}
          delivery={sellerManagerHint(ctx.role)}
        />
        {refunds ? (
          <SectionCard aria-labelledby="sale-refund-requests-title">
            <h2 id="sale-refund-requests-title">{tRefund('orderSection')}</h2>
            <RefundRequestRows
              rows={refunds.items.map(toRefundRequestRow)}
              hrefOf={ctx.paths.salesRefundRequest}
              viewer="seller"
              empty={tRefund('noOrderRequests')}
            />
            {refunds.next_cursor ? (
              <LinkRow>
                <Link href={ctx.paths.salesRefundRequests}>{tRefund('allLink')}</Link>
              </LinkRow>
            ) : null}
          </SectionCard>
        ) : null}
      </PanelSayfa>
    </main>
  );
}
