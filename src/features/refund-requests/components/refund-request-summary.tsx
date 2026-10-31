import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';

import type { BuyerRefundRequestView, RefundRequestRow, SellerRefundRequestView } from '../model';

/**
 * İade talebinin gösterimi (WEB-024; yönergesiz: sunucu sayfası ve tarayıcı bileşeni ortak, stilsiz). Alıcı, satıcı ve
 * finans aynı parçayı kullanır; gösterilen alanlar çağıranın görünüm modelidir (`model.ts`: satıcıda IBAN yok). Tutar
 * Go'nun kuruş alanı (`formatMoney`), ret gerekçesi finansın yazdığı gibi (Q-29: alıcıya aynen). `viewer` kendi tarafının
 * adını tekrar etmemek içindir (alıcı panelinde alıcı adı, satıcı panelinde satıcı adı yazılmaz).
 */
export type RefundRequestViewer = 'buyer' | 'seller' | 'staff';

type SummaryRequest = SellerRefundRequestView &
  Partial<Pick<BuyerRefundRequestView, 'target_iban_masked'>>;

function When({ iso }: { iso: string }) {
  const format = useFormatter();
  return (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
}

export function RefundRequestSummary({
  request: r,
  viewer,
  orderHref,
}: {
  request: SummaryRequest;
  viewer: RefundRequestViewer;
  orderHref?: string;
}) {
  const t = useTranslations('refundRequests');
  const dates = [
    ['requestedAt', r.requested_at],
    ['reviewedAt', r.reviewed_at],
    ['decidedAt', r.decided_at],
    ['withdrawnAt', r.withdrawn_at],
  ] as const;
  return (
    <>
      <p>{t(`explain.${r.status}`)}</p>
      <DescriptionList>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(r.status)}>{t(`statuses.${r.status}`)}</Badge>
        </dd>
        <dt>{t('fields.order')}</dt>
        <dd>
          {orderHref ? (
            <Link href={orderHref}>{t('fields.orderLink', { orderNo: r.order_no })}</Link>
          ) : (
            r.order_no
          )}
        </dd>
        <dt>{t('fields.line')}</dt>
        <dd>{r.line_title}</dd>
        {viewer !== 'buyer' ? (
          <>
            <dt>{t('fields.buyer')}</dt>
            <dd>{r.buyer_name}</dd>
          </>
        ) : null}
        {viewer !== 'seller' ? (
          <>
            <dt>{t('fields.seller')}</dt>
            <dd>{r.seller_name}</dd>
          </>
        ) : null}
        <dt>{t('fields.amount')}</dt>
        <dd>{formatMoney(r.amount, r.currency)}</dd>
        <dt>{t('fields.reason')}</dt>
        <dd>{t(`reasons.${r.reason}`)}</dd>
        <dt>{t('fields.explanation')}</dt>
        <dd>{r.explanation}</dd>
        {r.target_iban_masked ? (
          <>
            <dt>{t('fields.target')}</dt>
            <dd>{r.target_iban_masked}</dd>
          </>
        ) : null}
        <dt>{t('fields.evidence')}</dt>
        <dd>{r.has_evidence ? t('fields.evidenceYes') : t('fields.evidenceNo')}</dd>
        {dates.map(([key, value]) =>
          value ? (
            <div key={key}>
              <dt>{t(`fields.${key}`)}</dt>
              <dd>
                <When iso={value} />
              </dd>
            </div>
          ) : null,
        )}
        {r.rejection_reason ? (
          <>
            <dt>{t('fields.rejectionReason')}</dt>
            <dd>{r.rejection_reason}</dd>
          </>
        ) : null}
        {r.refund_status ? (
          <>
            <dt>{t('fields.refundStatus')}</dt>
            <dd>
              <Badge variant={statusBadgeVariant(r.refund_status)}>
                {t(`refundStatuses.${r.refund_status}`)}
              </Badge>
            </dd>
          </>
        ) : null}
      </DescriptionList>
    </>
  );
}

/**
 * Liste satırı: talebin özeti ve ayrıntı bağlantısı (açıklama ve IBAN satırda yok); kanıt reddedilmiş ya da taranmamışsa
 * kısa not (BE-154b).
 */
export function RefundRequestRowView({
  row,
  href,
  viewer,
}: {
  row: RefundRequestRow;
  href: string;
  viewer: RefundRequestViewer;
}) {
  const t = useTranslations('refundRequests');
  const titleId = `refund-request-${row.refund_request_id}`;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>
        <Link href={href}>
          {t('list.rowTitle', {
            line: row.line_title,
            amount: formatMoney(row.amount, row.currency),
          })}
        </Link>
      </h3>
      <DescriptionList>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(row.status)}>{t(`statuses.${row.status}`)}</Badge>
        </dd>
        <dt>{t('fields.order')}</dt>
        <dd>{row.order_no}</dd>
        {viewer !== 'buyer' ? (
          <>
            <dt>{t('fields.buyer')}</dt>
            <dd>{row.buyer_name}</dd>
          </>
        ) : null}
        {viewer !== 'seller' ? (
          <>
            <dt>{t('fields.seller')}</dt>
            <dd>{row.seller_name}</dd>
          </>
        ) : null}
        <dt>{t('fields.reason')}</dt>
        <dd>{t(`reasons.${row.reason}`)}</dd>
        <dt>{t('fields.requestedAt')}</dt>
        <dd>
          <When iso={row.requested_at} />
        </dd>
      </DescriptionList>
      {row.has_evidence ? (
        <EvidenceStateNote purpose="refund_request_evidence" state={row.evidence_file_state} />
      ) : null}
    </article>
  );
}

/** Satırlar (sayfalamasız: siparişin talepleri; boşsa `empty`). */
export function RefundRequestRows({
  rows,
  hrefOf,
  viewer,
  empty,
}: {
  rows: readonly RefundRequestRow[];
  hrefOf: (refundRequestId: string) => string;
  viewer: RefundRequestViewer;
  empty: string;
}) {
  if (rows.length === 0) return <p>{empty}</p>;
  return (
    <CardList>
      {rows.map((row) => (
        <CardListItem key={row.refund_request_id}>
          <RefundRequestRowView row={row} href={hrefOf(row.refund_request_id)} viewer={viewer} />
        </CardListItem>
      ))}
    </CardList>
  );
}
