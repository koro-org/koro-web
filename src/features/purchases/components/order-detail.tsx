import { getFormatter, getTranslations } from 'next-intl/server';

import { offersRefundRequest } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import type { OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import { formatMoney, formatRateBp } from '@/lib/money';
import type { OrgPanelPaths } from '@/lib/routes';

import { CancelOrderAction, EvidenceDownload, LineReceiptActions } from './order-actions';

/**
 * Sipariş ayrıntısı (`getOrder`, alıcı görünümü; WEB-013). Bütün tutarlar Go'nun alanlarıdır (ara toplam, KDV,
 * tevkifat, alıcı ücreti, ödenecek, ödenen, iade); istemci toplamaz. Sipariş banka bilgisi taşımaz (BE-127): ödeme
 * talimatı ayrı sayfadadır (`getOrderPaymentInstructions`; Go her hesap erişimini denetler); Model C'de yalnız doğrudan
 * havalelerin hazır olup olmadığı (`direct_payments_status`) okunur. Eylemler (iptal, teslim onayı,
 * itiraz, kanıt) şirket yöneticisi ipucuyla (`admin`) gösterilir; karar Go'nun. Ödenmiş siparişte iade talebi sayfasına
 * bağlantı verilir (Q-26, WEB-024; kalem başına uygunluk ve tutar o sayfada Go'dan).
 */
type Amount = { key: string; value?: number };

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
  const amounts: Amount[] = [
    { key: 'subtotal', value: o.subtotal_amount },
    { key: 'vat', value: o.vat_amount },
    { key: 'vatWithheld', value: o.vat_withheld_amount },
    { key: 'buyerFee', value: o.buyer_fee_amount },
    { key: 'total', value: o.total_amount },
    { key: 'payable', value: o.payable_amount },
    { key: 'koroCollect', value: o.koro_collect_amount },
    { key: 'directToPayee', value: o.direct_to_payee_amount },
    { key: 'paid', value: o.paid_amount },
    { key: 'refunded', value: o.refunded_amount },
  ];
  const awaiting = o.status === 'awaiting_payment';
  return (
    <>
      <dl>
        <dt>{t('reference')}</dt>
        <dd>{o.order_no}</dd>
        <dt>{t('status')}</dt>
        <dd>{tStatus(o.status)}</dd>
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
      </dl>
      {awaiting ? (
        <p>
          <Link href={paths.orderPayment(o.order_id)}>{t('paymentLink')}</Link>
        </p>
      ) : null}
      {awaiting && o.direct_payments_status === 'unavailable' ? (
        <p role="status">{t('directPaymentsUnavailable')}</p>
      ) : null}
      <section aria-labelledby="order-amounts-title">
        <h2 id="order-amounts-title">{t('amountsTitle')}</h2>
        <dl>
          {amounts.map((a) =>
            a.value !== undefined && (a.value !== 0 || a.key === 'payable') ? (
              <div key={a.key}>
                <dt>{t(`amounts.${a.key}` as never)}</dt>
                <dd>{formatMoney(a.value, o.currency)}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </section>
      {o.buyer_snapshot ? (
        <section aria-labelledby="order-buyer-title">
          <h2 id="order-buyer-title">{t('buyerTitle')}</h2>
          <p>{o.buyer_snapshot.title}</p>
          {o.buyer_snapshot.tax_office || o.buyer_snapshot.tax_no ? (
            <p>
              {[o.buyer_snapshot.tax_office, o.buyer_snapshot.tax_no].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          {o.buyer_snapshot.address ? <p>{o.buyer_snapshot.address}</p> : null}
        </section>
      ) : null}
      <section aria-labelledby="order-lines-title">
        <h2 id="order-lines-title">{t('linesTitle')}</h2>
        <ul>
          {o.lines.map((line) => (
            <li key={line.line_id}>
              <OrderLine line={line} currency={o.currency} admin={admin} when={when} />
            </li>
          ))}
        </ul>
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
      <dl>
        <dt>{t('line.seller')}</dt>
        <dd>{line.seller.name}</dd>
        <dt>{t('line.quantity')}</dt>
        <dd>{line.quantity}</dd>
        <dt>{t('line.unitPrice')}</dt>
        <dd>{formatMoney(line.unit_price_amount, currency)}</dd>
        <dt>{t('line.net')}</dt>
        <dd>{formatMoney(line.net_amount, currency)}</dd>
        <dt>{t('line.vat')}</dt>
        <dd>
          {formatMoney(line.vat_amount, currency)} ({formatRateBp(line.vat_rate_bp)})
        </dd>
        {line.vat_withheld_amount !== 0 ? (
          <>
            <dt>{t('line.vatWithheld')}</dt>
            <dd>{formatMoney(line.vat_withheld_amount, currency)}</dd>
          </>
        ) : null}
        {line.buyer_fee_amount !== 0 ? (
          <>
            <dt>{t('line.buyerFee')}</dt>
            <dd>{formatMoney(line.buyer_fee_amount, currency)}</dd>
          </>
        ) : null}
        <dt>{t('line.payable')}</dt>
        <dd>{formatMoney(line.payable_amount, currency)}</dd>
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
      </dl>
      {line.deliverables.length > 0 ? (
        <ul>
          {line.deliverables.map((d) => (
            <li key={d.key}>{d.label}</li>
          ))}
        </ul>
      ) : null}
      {admin && line.fulfillment_status === 'marked' ? (
        <LineReceiptActions lineId={line.line_id} title={line.title_snapshot} />
      ) : null}
      {admin && line.has_fulfillment_evidence ? <EvidenceDownload lineId={line.line_id} /> : null}
    </article>
  );
}
