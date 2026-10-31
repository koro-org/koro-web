import { useFormatter, useTranslations } from 'next-intl';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import type { OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import { DroppedLineNote } from '@/features/purchases/components/amounts';
import { deliveryEvidenceOpen } from '@/features/purchases/line-evidence';
import { formatMoney, formatRateBp } from '@/lib/money';

import { LineDelivery } from './line-delivery';
import { useStatusLabel } from './status-label';

/** Siparişin bu satıcının kalemlerinden durumu (`OrderDTO.seller_status`, BE-141; Q-31). */
export type SellerStatus = NonNullable<OrderDTO['seller_status']>;

/**
 * Siparişin satıcı görünümü (`getOrder`, `view: seller`; WEB-012; 03 k26, 04 §C.2 `SellerOrderView`): sipariş
 * referansı ve **satıcı durumu** (`seller_status`: yalnız bu org'un kalemlerinden; başka satıcının iadesi/itirazı
 * görünmez, WEB-029), alıcının unvanı ve **yalnız bu org'un kalemleri** (sayfa süzer: adres tutarlılığı). Her kalemde
 * Go'nun tutarları: birim fiyat, net, KDV, tevkifat, brüt, komisyon ve komisyon KDV'si, satıcının net payı. Ödeme modeli
 * (`model_code`) ve tam ödenme zamanı (`paid_at`) satıcıya da döner (03 k26, BE-127); alıcının sipariş toplamı ve ödeme
 * ayrıntısı dönmez; istemci de hesaplamaz. Ödenmeden teklifi iptal edilip siparişten çıkan kalem (`dropped_at`, BE-134)
 * "düştü" notuyla gösterilir (WEB-025). `delivery`: teslim eylemlerinin ipucu (`SalesListView` gibi; WEB-031).
 */
export function SellerOrder({
  orgId,
  order,
  lines,
  delivery = true,
}: {
  orgId: string;
  order: Pick<
    OrderDTO,
    | 'order_no'
    | 'buyer_title'
    | 'placed_at'
    | 'paid_at'
    | 'completed_at'
    | 'cancelled_at'
    | 'currency'
    | 'model_code'
  > & { seller_status: SellerStatus };
  lines: readonly OrderLineDTO[];
  delivery?: boolean;
}) {
  const t = useTranslations('sales');
  const label = useStatusLabel();
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const dates = [
    ['placedAt', order.placed_at],
    ['paidAt', order.paid_at],
    ['completedAt', order.completed_at],
    ['cancelledAt', order.cancelled_at],
  ] as const;
  return (
    <>
      <DescriptionList>
        <dt>{t('fields.orderNo')}</dt>
        <dd>{order.order_no}</dd>
        <dt>{t('fields.orderStatus')}</dt>
        <dd>{label('orderStatuses', order.seller_status)}</dd>
        {order.model_code ? (
          <>
            <dt>{t('fields.model')}</dt>
            <dd>{label('modelCodes', order.model_code)}</dd>
          </>
        ) : null}
        {order.buyer_title ? (
          <>
            <dt>{t('fields.buyer')}</dt>
            <dd>{order.buyer_title}</dd>
          </>
        ) : null}
        {dates.map(([key, iso]) =>
          iso ? (
            <div key={key}>
              <dt>{t(`fields.${key}`)}</dt>
              <dd>
                <time dateTime={iso}>{when(iso)}</time>
              </dd>
            </div>
          ) : null,
        )}
      </DescriptionList>
      <section aria-labelledby="order-lines-title">
        <h2 id="order-lines-title">{t('order.linesTitle')}</h2>
        <CardList>
          {lines.map((line) => (
            <CardListItem key={line.line_id}>
              <SellerLine
                orgId={orgId}
                line={line}
                currency={order.currency}
                sellerStatus={order.seller_status}
                delivery={delivery}
              />
            </CardListItem>
          ))}
        </CardList>
      </section>
    </>
  );
}

function SellerLine({
  orgId,
  line,
  currency,
  sellerStatus,
  delivery,
}: {
  orgId: string;
  line: OrderLineDTO;
  currency: string;
  sellerStatus: SellerStatus;
  delivery: boolean;
}) {
  const t = useTranslations('sales');
  const label = useStatusLabel();
  const format = useFormatter();
  const money = (amount: number) => formatMoney(amount, currency);
  const titleId = `line-${line.line_id}`;
  const amounts = [
    ['unitPrice', line.unit_price_amount],
    ['net', line.net_amount],
    ['vat', line.vat_amount],
    ['vatWithheld', line.vat_withheld_amount || undefined],
    ['gross', line.gross_amount],
    ['commission', line.commission_amount],
    ['commissionVat', line.commission_vat_amount],
    ['sellerNet', line.seller_net_amount],
  ] as const;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>{line.title_snapshot}</h3>
      {line.dropped_at ? <DroppedLineNote at={line.dropped_at} view="seller" /> : null}
      <DescriptionList>
        <dt>{t('fields.quantity')}</dt>
        <dd>{line.quantity}</dd>
        <dt>{t('fields.vatRate')}</dt>
        <dd>{formatRateBp(line.vat_rate_bp)}</dd>
        {amounts.map(([key, amount]) =>
          amount !== undefined ? (
            <div key={key}>
              <dt>{t(`fields.${key}`)}</dt>
              <dd>{money(amount)}</dd>
            </div>
          ) : null,
        )}
        <dt>{t('fields.fulfillment')}</dt>
        <dd>{label('fulfillmentStatuses', line.fulfillment_status)}</dd>
        {line.fulfilled_at ? (
          <>
            <dt>{t('fields.fulfilledAt')}</dt>
            <dd>
              <time dateTime={line.fulfilled_at}>
                {format.dateTime(new Date(line.fulfilled_at), { dateStyle: 'medium' })}
              </time>
              {line.fulfilled_via ? ` (${label('fulfilledVia', line.fulfilled_via)})` : null}
            </dd>
          </>
        ) : null}
        {line.dispute_window_ends_at ? (
          <>
            <dt>{t('fields.disputeWindowEndsAt')}</dt>
            <dd>
              <time dateTime={line.dispute_window_ends_at}>
                {format.dateTime(new Date(line.dispute_window_ends_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {line.deliverables.length > 0 ? (
        <>
          <h4>{t('fields.deliverables')}</h4>
          <CardList>
            {line.deliverables.map((d) => (
              <CardListItem key={d.key}>{d.label}</CardListItem>
            ))}
          </CardList>
        </>
      ) : null}
      {delivery ? (
        <LineDelivery
          orgId={orgId}
          lineId={line.line_id}
          fulfillmentStatus={line.fulfillment_status}
          sellerStatus={sellerStatus}
          hasEvidence={line.has_fulfillment_evidence}
          evidenceState={line.fulfillment_evidence_file_state}
          evidenceOpen={deliveryEvidenceOpen(line)}
          evidenceReplacedAt={line.fulfillment_evidence_replaced_at}
        />
      ) : null}
    </article>
  );
}
