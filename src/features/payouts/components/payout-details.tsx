import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { EvidenceFile } from '@/features/files/components/evidence-file';

import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';

import type { PayoutView } from '../view';
import { PayoutReceiptDownload } from './payout-receipt';

/**
 * Hakediş ödemesinin ayrıntısı (`getOrgPayout`; WEB-012): tutar (Go'nun), hesap (maskeli), durum ve dört göz adımları,
 * ödediği satış kalemleri, banka referansı ve dekont (ödendiyse; yalnız tıklanınca imzalı adres). Dekont reddedildiyse
 * (`receipt_file_state`, BE-154) indirme yerine rozet; yeniden yükleme yalnız finans yönetiminin sayfasında
 * (`receiptReplace`, `adminReplacePayoutReceipt`), kulüp/üniversite "finans ekibi yeniden yükleyecek" notunu görür.
 * Kaydın tarafı olan kuruluşun üyesi personele dekont düğmesi yerine taraf notu (`receiptPartyOnly`, BE-254).
 */
export function PayoutDetails({
  orgId,
  payout,
  saleHref,
  receiptReplace,
}: {
  orgId: string;
  payout: PayoutView;
  saleHref: (orderId: string) => string;
  /** Reddedilmiş dekontu yenileme eylemi (finans yönetimi; yalnız rol ipucu varken). */
  receiptReplace?: ReactNode;
}) {
  const t = useTranslations('payouts');
  const tParty = useTranslations('partyErrors');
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
      <DescriptionList>
        <dt>{t('fields.amount')}</dt>
        <dd>{money(payout.amount)}</dd>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(payout.status)}>
            {t(`statuses.${payout.status}`)}
          </Badge>
        </dd>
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
      </DescriptionList>
      {payout.receiptPartyOnly ? (
        <Notice role="note">{tParty('forbidden')}</Notice>
      ) : payout.hasReceipt ? (
        <EvidenceFile
          purpose="payout_receipt"
          state={payout.receipt_file_state}
          download={<PayoutReceiptDownload orgId={orgId} payoutId={payout.payout_id} />}
          replace={receiptReplace}
        />
      ) : null}
      {payout.items && payout.items.length > 0 ? (
        <section aria-labelledby="payout-items-title">
          <h2 id="payout-items-title">{t('itemsTitle')}</h2>
          <CardList>
            {payout.items.map((item) => (
              <CardListItem key={item.line_id}>
                <Link href={saleHref(item.order_id)}>
                  {t('itemValue', { orderNo: item.order_no, amount: money(item.amount) })}
                </Link>
              </CardListItem>
            ))}
          </CardList>
        </section>
      ) : null}
    </>
  );
}
