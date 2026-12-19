import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { DateTime } from '@/features/admin/components/date-time';
import { Field } from '@/features/admin/finance/components/eyes';
import { ORDER_PARAM, RECORD_PARAM } from '@/features/admin/finance/model';
import {
  DirectPaymentConfirmation,
  DisputeResolution,
} from '@/features/admin/finance/orders/components/order-admin-actions';
import { getEnumLabel } from '@/features/admin/finance/server/labels';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { fetchMine } from '@/features/me/server/fetch';
import { EvidenceDownload } from '@/features/purchases/components/order-actions';
import { deliveryEvidenceOpen } from '@/features/purchases/line-evidence';
import { Link } from '@/i18n/navigation';
import { getGetOrderUrl, type getOrderResponse } from '@/lib/api/generated/endpoints/orders/orders';
import { isUuid } from '@/lib/ids';
import { formatMoney, formatRateBp } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financeOrder');

const F = ADMIN_PATHS.finance;

/**
 * Sipariş (WEB-017; `getOrder`, platform personeline alıcı görünümü: toplamlar, ödeme, bütün kalemler; komisyon yok).
 * Bütün tutarlar Go'nun alanlarıdır (istemci toplamaz). Kalem başına teslim durumu, kanıt (yalnız tıklanınca imzalı
 * adres) ve itiraz çözümü; Model C'de doğrudan ödeme teyidi; ödemeler, iadeler, faturalar, defter bağlantıları.
 */
export default async function Page({ params }: AdminRouteParams<{ siparis: string }>) {
  const ctx = await openAdminPage(params);
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardAdminPage(async () => {
    const [t, tp, label, o] = await Promise.all([
      getTranslations('admin.finance.orders'),
      getTranslations('purchases.order'),
      getEnumLabel(),
      fetchMine<getOrderResponse>(getGetOrderUrl(siparis)),
    ]);
    const money = (amount: number) => formatMoney(amount, o.currency);
    const amounts = [
      ['subtotal', o.subtotal_amount],
      ['vat', o.vat_amount],
      ['vatWithheld', o.vat_withheld_amount],
      ['buyerFee', o.buyer_fee_amount],
      ['total', o.total_amount],
      ['payable', o.payable_amount],
      ['koroCollect', o.koro_collect_amount],
      ['directToPayee', o.direct_to_payee_amount],
      ['paid', o.paid_amount],
      ['refunded', o.refunded_amount],
    ] as const;
    const query = { [ORDER_PARAM]: o.order_id };
    return (
      <AdminPage
        title={t('detailTitle', { orderNo: o.order_no })}
        back={{ href: F.orders, label: t('back') }}
      >
        <DescriptionList>
          <dt>{tp('status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(o.status)}>
              {label('purchases.orderStatuses', o.status)}
            </Badge>
          </dd>
          <Field label={t('modelLabel')} value={o.model_code} />
          <Field label={t('buyer')} value={o.buyer_snapshot?.title ?? o.buyer_title} />
          <dt>{t('placedAt')}</dt>
          <dd>
            <DateTime iso={o.placed_at} />
          </dd>
          <Field
            label={t('expiresAt')}
            value={
              o.expires_at && o.status === 'awaiting_payment' ? (
                <DateTime iso={o.expires_at} />
              ) : undefined
            }
          />
          <Field label={t('paidAt')} value={o.paid_at ? <DateTime iso={o.paid_at} /> : undefined} />
          <Field
            label={t('cancelledAt')}
            value={o.cancelled_at ? <DateTime iso={o.cancelled_at} /> : undefined}
          />
        </DescriptionList>
        <SectionCard aria-labelledby="order-amounts-title">
          <h2 id="order-amounts-title">{tp('amountsTitle')}</h2>
          <DescriptionList>
            {amounts.map(([key, value]) =>
              value !== undefined ? (
                <div key={key}>
                  <dt>{tp(`amounts.${key}`)}</dt>
                  <dd>{money(value)}</dd>
                </div>
              ) : null,
            )}
          </DescriptionList>
        </SectionCard>
        <LinkList>
          <li>
            <Link href={{ pathname: F.payments, query }}>{t('paymentsLink')}</Link>
          </li>
          <li>
            <Link href={{ pathname: F.refunds, query }}>{t('refundsLink')}</Link>
          </li>
          <li>
            <Link href={{ pathname: F.refundRequests, query }}>{t('refundRequestsLink')}</Link>
          </li>
          <li>
            <Link href={{ pathname: F.invoices, query }}>{t('invoicesLink')}</Link>
          </li>
          <li>
            <Link href={{ pathname: F.ledger, query: { [RECORD_PARAM]: o.order_id } }}>
              {t('ledgerLink')}
            </Link>
          </li>
          {o.org_id ? (
            <li>
              <Link href={F.org(o.org_id)}>{t('buyerLink')}</Link>
            </li>
          ) : null}
        </LinkList>
        {o.status === 'awaiting_payment' &&
        o.model_code === 'C' &&
        canHint(ctx.roles, 'transferManage') ? (
          <DirectPaymentConfirmation orderId={o.order_id} />
        ) : null}
        <section aria-labelledby="order-lines-title">
          <h2 id="order-lines-title">{tp('linesTitle')}</h2>
          <CardList>
            {o.lines.map((line) => (
              <CardListItem key={line.line_id}>
                <article aria-labelledby={`line-${line.line_id}`}>
                  <h3 id={`line-${line.line_id}`}>{line.title_snapshot}</h3>
                  <DescriptionList>
                    <dt>{tp('line.seller')}</dt>
                    <dd>{line.seller.name}</dd>
                    <dt>{tp('line.quantity')}</dt>
                    <dd>{line.quantity}</dd>
                    <dt>{tp('line.unitPrice')}</dt>
                    <dd>{money(line.unit_price_amount)}</dd>
                    <dt>{tp('line.net')}</dt>
                    <dd>{money(line.net_amount)}</dd>
                    <dt>{tp('line.vat')}</dt>
                    <dd>
                      {money(line.vat_amount)} ({formatRateBp(line.vat_rate_bp)})
                    </dd>
                    <dt>{tp('line.payable')}</dt>
                    <dd>{money(line.payable_amount)}</dd>
                    <dt>{tp('line.fulfillment')}</dt>
                    <dd>{label('purchases.order.fulfillment', line.fulfillment_status)}</dd>
                    <Field
                      label={tp('line.fulfilledAt')}
                      value={line.fulfilled_at ? <DateTime iso={line.fulfilled_at} /> : undefined}
                    />
                    <Field
                      label={tp('line.disputeUntil')}
                      value={
                        line.dispute_window_ends_at ? (
                          <DateTime iso={line.dispute_window_ends_at} />
                        ) : undefined
                      }
                    />
                    <dt>{t('lineId')}</dt>
                    <dd>
                      <code>{line.line_id}</code>
                    </dd>
                  </DescriptionList>
                  {line.has_fulfillment_evidence && canHint(ctx.roles, 'orderDispute') ? (
                    <EvidenceFile
                      purpose="delivery_evidence"
                      state={line.fulfillment_evidence_file_state}
                      closed={!deliveryEvidenceOpen(line)}
                      replacedAt={line.fulfillment_evidence_replaced_at}
                      download={<EvidenceDownload lineId={line.line_id} />}
                    />
                  ) : null}
                  {line.fulfillment_status === 'disputed' && canHint(ctx.roles, 'orderDispute') ? (
                    <DisputeResolution lineId={line.line_id} title={line.title_snapshot} />
                  ) : null}
                </article>
              </CardListItem>
            ))}
          </CardList>
        </section>
      </AdminPage>
    );
  });
}
