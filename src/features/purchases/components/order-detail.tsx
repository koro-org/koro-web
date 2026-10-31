import { getFormatter, getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { offersRefundRequest } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import type { OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { deliveryEvidenceOpen } from '../line-evidence';
import { DroppedLineNote, LineAmountItems, type OrderAmountKey, OrderAmountItems } from './amounts';
import { CancelOrderAction, EvidenceDownload, LineReceiptActions } from './order-actions';

/**
 * Sipariş ayrıntısı (`getOrder`, alıcı görünümü; WEB-013). Bütün tutarlar Go'nun alanlarıdır (ara toplam, KDV,
 * tevkifat, alıcı ücreti, ödenecek, ödenen, iade); istemci toplamaz. Sipariş banka bilgisi taşımaz (BE-127): ödeme
 * talimatı ayrı sayfadadır (`getOrderPaymentInstructions`; Go her hesap erişimini denetler); Model C'de yalnız doğrudan
 * havalelerin hazır olup olmadığı (`direct_payments_status`) okunur. Eylemler (iptal, teslim onayı,
 * itiraz, kanıt) şirket yöneticisi ipucuyla (`admin`) gösterilir; karar Go'nun. Ödenmiş siparişte iade talebi sayfasına
 * bağlantı verilir (Q-26, WEB-024; kalem başına uygunluk ve tutar o sayfada Go'dan). Ödenmeden teklifi iptal edilen kalem
 * (`dropped_at`, BE-134) "düştü" notuyla gösterilir; sipariş tutarları zaten kalan kalemlerindir (WEB-025).
 */
const AMOUNTS: readonly OrderAmountKey[] = [
  'subtotal',
  'vat',
  'vatWithheld',
  'buyerFee',
  'total',
  'payable',
  'koroCollect',
  'directToPayee',
  'paid',
  'refunded',
];

export async function OrderDetail({
  order: o,
  paths,
  admin,
}: {
  order: OrderDTO;
  paths: OrgPanelPaths['company'];
  admin: boolean;
}) {
  const [t, tStatus, format] = await Promise.all([
    getTranslations('purchases.order'),
    getTranslations('purchases.orderStatuses'),
    getFormatter(),
  ]);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'long', timeStyle: 'short' });
  const dates: { key: string; value?: string }[] = [
    { key: 'placedAt', value: o.placed_at },
    { key: 'expiresAt', value: o.status === 'awaiting_payment' ? o.expires_at : undefined },
    { key: 'paidAt', value: o.paid_at },
    { key: 'completedAt', value: o.completed_at },
    { key: 'cancelledAt', value: o.cancelled_at },
  ];
  const awaiting = o.status === 'awaiting_payment';
  return (
    <>
      <DescriptionList>
        <dt>{t('reference')}</dt>
        <dd>{o.order_no}</dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(o.status)}>{tStatus(o.status)}</Badge>
        </dd>
        {dates.map((d) =>
          d.value ? (
            <div key={d.key}>
              <dt>{t(`dates.${d.key}` as never)}</dt>
              <dd>
                <time dateTime={d.value}>{when(d.value)}</time>
              </dd>
            </div>
          ) : null,
        )}
      </DescriptionList>
      {awaiting ? (
        <p>
          <Link href={paths.orderPayment(o.order_id)}>{t('paymentLink')}</Link>
        </p>
      ) : null}
      {awaiting && o.direct_payments_status === 'unavailable' ? (
        <Notice role="status" variant="warning">
          {t('directPaymentsUnavailable')}
        </Notice>
      ) : null}
      <SectionCard aria-labelledby="order-amounts-title">
        <h2 id="order-amounts-title">{t('amountsTitle')}</h2>
        <DescriptionList>
          <OrderAmountItems amounts={o} keys={AMOUNTS} />
        </DescriptionList>
      </SectionCard>
      {o.buyer_snapshot ? (
        <SectionCard aria-labelledby="order-buyer-title">
          <h2 id="order-buyer-title">{t('buyerTitle')}</h2>
          <p>{o.buyer_snapshot.title}</p>
          {o.buyer_snapshot.tax_office || o.buyer_snapshot.tax_no ? (
            <p>
              {[o.buyer_snapshot.tax_office, o.buyer_snapshot.tax_no].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          {o.buyer_snapshot.address ? <p>{o.buyer_snapshot.address}</p> : null}
        </SectionCard>
      ) : null}
      <section aria-labelledby="order-lines-title">
        <h2 id="order-lines-title">{t('linesTitle')}</h2>
        <CardList>
          {o.lines.map((line) => (
            <CardListItem key={line.line_id}>
              <OrderLine line={line} currency={o.currency} admin={admin} when={when} />
            </CardListItem>
          ))}
        </CardList>
      </section>
      {admin && awaiting ? <CancelOrderAction orderId={o.order_id} /> : null}
      {offersRefundRequest(o.status) ? (
        <p>
          {t('refundNote')} <Link href={paths.orderRefund(o.order_id)}>{t('refundLink')}</Link>
        </p>
      ) : null}
    </>
  );
}

async function OrderLine({
  line,
  currency,
  admin,
  when,
}: {
  line: OrderLineDTO;
  currency: string;
  admin: boolean;
  when: (iso: string) => string;
}) {
  const t = await getTranslations('purchases.order');
  return (
    <article aria-labelledby={`line-${line.line_id}`}>
      <h3 id={`line-${line.line_id}`}>{line.title_snapshot}</h3>
      {line.dropped_at ? <DroppedLineNote at={line.dropped_at} view="buyer" /> : null}
      <DescriptionList>
        <dt>{t('line.seller')}</dt>
        <dd>{line.seller.name}</dd>
        <dt>{t('line.quantity')}</dt>
        <dd>{line.quantity}</dd>
        <LineAmountItems line={line} currency={currency} />
        <dt>{t('line.fulfillment')}</dt>
        <dd>{t(`fulfillment.${line.fulfillment_status}`)}</dd>
        {line.fulfilled_at ? (
          <>
            <dt>{t('line.fulfilledAt')}</dt>
            <dd>
              <time dateTime={line.fulfilled_at}>{when(line.fulfilled_at)}</time>
            </dd>
          </>
        ) : null}
        {line.dispute_window_ends_at && line.fulfillment_status === 'marked' ? (
          <>
            <dt>{t('line.disputeUntil')}</dt>
            <dd>
              <time dateTime={line.dispute_window_ends_at}>
                {when(line.dispute_window_ends_at)}
              </time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {line.deliverables.length > 0 ? (
        <CardList>
          {line.deliverables.map((d) => (
            <CardListItem key={d.key}>{d.label}</CardListItem>
          ))}
        </CardList>
      ) : null}
      {admin && line.fulfillment_status === 'marked' ? (
        <LineReceiptActions lineId={line.line_id} title={line.title_snapshot} />
      ) : null}
      {admin && line.has_fulfillment_evidence ? (
        <EvidenceFile
          purpose="delivery_evidence"
          state={line.fulfillment_evidence_file_state}
          closed={!deliveryEvidenceOpen(line)}
          replacedAt={line.fulfillment_evidence_replaced_at}
          download={<EvidenceDownload lineId={line.line_id} />}
        />
      ) : null}
    </article>
  );
}
