'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import { Link } from '@/i18n/navigation';
import { adminListPayments } from '@/lib/api/generated/endpoints/payments/payments';
import type { AdminListPaymentsParams, PaymentDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { useEnumLabel } from '../../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../../list';

/**
 * Ödemeler (`adminListPayments`, en yeni önce; 03 §5.16 `payments.payment.list` pad + fin; WEB-017). Havale ödemesinin
 * tutarı havalenin tamamıdır (fazla ödeme dahil); iade edilen kısım Go'nun alanı. Bölüşüm ve iadeler ayrıntıda; doğrudan
 * ödemenin kanıtı reddedilmiş ya da taranmamışsa kısa not (BE-154b).
 */
const F = ADMIN_PATHS.finance;

export function PaymentListView({
  params,
  first,
}: {
  params: AdminListPaymentsParams;
  first: CursorPage<PaymentDTO>;
}) {
  const t = useTranslations('admin.finance.payments');
  const label = useEnumLabel();
  const pages = useCursorPages<PaymentDTO>(first, (cursor) =>
    adminListPayments({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <p>{t('empty')}</p>;
  return (
    <>
      <ul>
        {pages.items.map((p) => (
          <li key={p.payment_id}>
            <p>
              <Link href={F.payment(p.payment_id)}>{formatMoney(p.amount, p.currency)}</Link>
              {' · '}
              {label('admin.finance.payments.statuses', p.status)}
              {' · '}
              {label('admin.finance.payments.providers', p.provider)}
              {p.refunded_amount > 0
                ? ` · ${t('refunded', { amount: formatMoney(p.refunded_amount, p.currency) })}`
                : null}
            </p>
            <p>
              <Link href={F.order(p.order_id)}>{t('orderLink')}</Link>
              {p.captured_at ? (
                <>
                  {' · '}
                  {t('capturedAt')} <DateTime iso={p.captured_at} />
                </>
              ) : null}
            </p>
            <EvidenceStateNote purpose="transfer_receipt" state={p.evidence_file_state} />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
