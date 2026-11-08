'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgSales } from '@/lib/api/generated/endpoints/orders/orders';
import type {
  ListOrgSalesFulfillmentStatus,
  SalesOutputBody,
  SellerLineDTO,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { DroppedLineNote } from '@/features/purchases/components/amounts';
import { deliveryEvidenceOpen } from '@/features/purchases/line-evidence';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { LineDelivery } from './line-delivery';
import { useStatusLabel } from './status-label';

/**
 * Satılan kalemler (`listOrgSales`, satıcı görünümü, en yeni önce; WEB-012; 03 k26): kalem, sipariş referansı,
 * siparişin bu org'un kalemlerinden durumu (`seller_status`, BE-141; eski `order_status` okunmaz, WEB-029) ve alıcının
 * unvanı. Tutarlar Go'nun alanı: brüt (KDV dahil) ve satıcının net payı (komisyon ve komisyon KDV'si
 * düşülmüş). Düşen kalem (`dropped_at`, BE-134) notla işaretlenir (WEB-025). Devam sayfaları istemcide (imleç URL'ye girmez); teslim eylemleri satırda.
 * `delivery` teslim eylemlerinin ipucudur (`sellerManagerHint`, WEB-031): kariyer merkezi kalemleri görür, teslim
 * işaretleyemez ve kanıtı indiremez (03 k-cs); karar yine Go'nun.
 */
export function SalesListView({
  orgId,
  kind,
  fulfillment,
  eventId,
  first,
  delivery = true,
}: {
  orgId: string;
  kind: PanelKind;
  fulfillment?: ListOrgSalesFulfillmentStatus;
  /** BE-199 etkinlik süzgeci (`event_id`); devam sayfaları da aynı süzgeçle. */
  eventId?: string;
  first: SalesOutputBody;
  delivery?: boolean;
}) {
  const t = useTranslations('sales');
  const pages = useCursorPages(first, (cursor) =>
    listOrgSales(orgId, {
      limit: ORG_PAGE_SIZE,
      cursor,
      ...(fulfillment ? { fulfillment_status: fulfillment } : {}),
      ...(eventId ? { event_id: eventId } : {}),
    }),
  );
  if (pages.items.length === 0) {
    return <EmptyState title={eventId ? t('list.emptyEvent') : t('list.empty')} />;
  }
  return (
    <>
      <CardList>
        {pages.items.map((line) => (
          <CardListItem key={line.line_id}>
            <SaleRow
              orgId={orgId}
              href={orgPanelPaths(kind, orgId).sale(line.order_id)}
              line={line}
              delivery={delivery}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function SaleRow({
  orgId,
  href,
  line,
  delivery,
}: {
  orgId: string;
  href: string;
  line: SellerLineDTO;
  delivery: boolean;
}) {
  const t = useTranslations('sales');
  const label = useStatusLabel();
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const titleId = `sale-${line.line_id}`;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>{line.title_snapshot}</h3>
      {line.dropped_at ? <DroppedLineNote at={line.dropped_at} view="seller" /> : null}
      <DescriptionList>
        <dt>{t('fields.order')}</dt>
        <dd>
          <Link href={href}>{t('fields.orderLink', { orderNo: line.order_no })}</Link>
        </dd>
        <dt>{t('fields.buyer')}</dt>
        <dd>{line.buyer_title}</dd>
        <dt>{t('fields.quantity')}</dt>
        <dd>{line.quantity}</dd>
        <dt>{t('fields.gross')}</dt>
        <dd>{formatMoney(line.gross_amount, line.currency)}</dd>
        <dt>{t('fields.sellerNet')}</dt>
        <dd>{formatMoney(line.seller_net_amount, line.currency)}</dd>
        <dt>{t('fields.orderStatus')}</dt>
        <dd>{label('orderStatuses', line.seller_status)}</dd>
        <dt>{t('fields.fulfillment')}</dt>
        <dd>{label('fulfillmentStatuses', line.fulfillment_status)}</dd>
        {line.dispute_window_ends_at ? (
          <>
            <dt>{t('fields.disputeWindowEndsAt')}</dt>
            <dd>
              <time dateTime={line.dispute_window_ends_at}>
                {when(line.dispute_window_ends_at)}
              </time>
            </dd>
          </>
        ) : null}
        {line.paid_out_at ? (
          <>
            <dt>{t('fields.paidOutAt')}</dt>
            <dd>
              <time dateTime={line.paid_out_at}>{when(line.paid_out_at)}</time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {delivery ? (
        <LineDelivery
          orgId={orgId}
          lineId={line.line_id}
          fulfillmentStatus={line.fulfillment_status}
          sellerStatus={line.seller_status}
          hasEvidence={line.has_fulfillment_evidence}
          evidenceState={line.fulfillment_evidence_file_state}
          evidenceOpen={deliveryEvidenceOpen(line)}
          evidenceReplacedAt={line.fulfillment_evidence_replaced_at}
        />
      ) : null}
    </article>
  );
}
