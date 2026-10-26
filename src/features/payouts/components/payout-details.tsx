import { useFormatter, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';

import type { PayoutView } from '../view';
import { PayoutReceiptDownload } from './payout-receipt';

/**
 * Hakediş ödemesinin ayrıntısı (`getOrgPayout`; WEB-012): tutar (Go'nun), hesap (maskeli), durum ve dört göz adımları,
 * ödediği satış kalemleri, banka referansı ve dekont (ödendiyse; yalnız tıklanınca imzalı adres).
 */
export function PayoutDetails({
  orgId,
  payout,
  saleHref,
}: {
  orgId: string;
  payout: PayoutView;
  saleHref: (orderId: string) => string;
}) {
  const t = useTranslations('payouts');
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const money = (amount: number) => formatMoney(amount, payout.currency);
  const dates = [
    ['createdAt', payout.created_at],
    ['approvedAt', payout.approved_at],
    ['paidAt', payout.paid_at],
    ['cancelledAt', payout.cancelled_at],
  ] as const;
  return (
    <>
      <p>{t(`explain.${payout.status}`)}</p>
      <dl>
        <dt>{t('fields.amount')}</dt>
        <dd>{money(payout.amount)}</dd>
        <dt>{t('fields.status')}</dt>
        <dd>{t(`statuses.${payout.status}`)}</dd>
        <dt>{t('fields.account')}</dt>
        <dd>
          {t('fields.accountValue', { holder: payout.holder_snapshot, iban: payout.iban_masked })}
        </dd>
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
        {payout.bank_reference ? (
          <>
            <dt>{t('fields.bankReference')}</dt>
            <dd>{payout.bank_reference}</dd>
          </>
        ) : null}
        {payout.cancel_reason ? (
          <>
            <dt>{t('fields.cancelReason')}</dt>
            <dd>{payout.cancel_reason}</dd>
          </>
        ) : null}
        {payout.failure_reason ? (
          <>
            <dt>{t('fields.failureReason')}</dt>
            <dd>{payout.failure_reason}</dd>
          </>
        ) : null}
      </dl>
      {payout.hasReceipt ? (
        <PayoutReceiptDownload orgId={orgId} payoutId={payout.payout_id} />
      ) : null}
      {payout.items && payout.items.length > 0 ? (
        <section aria-labelledby="payout-items-title">
          <h2 id="payout-items-title">{t('itemsTitle')}</h2>
          <ul>
            {payout.items.map((item) => (
              <li key={item.line_id}>
                <Link href={saleHref(item.order_id)}>
                  {t('itemValue', { orderNo: item.order_no, amount: money(item.amount) })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
