'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { useEnumLabel } from '../../../components/use-enum-label';
import type { TransferView } from '../../view';

/**
 * Gelen havale satırları (liste ve bellek içi arama ortak; WEB-017): değer tarihi, Go'nun tutarı, durum, banka
 * referansı, açıklamada bulunan referans kodu, gönderici (ad + maskeli IBAN); dekontu ya da iade dekontu reddedilmiş ya da
 * taranmamışsa kısa not (BE-154b). Ayrıntı ve adımlar havale sayfasında.
 */
const F = ADMIN_PATHS.finance;

export function TransferRows({
  pages,
}: {
  pages: {
    items: readonly TransferView[];
    hasMore: boolean;
    loading: boolean;
    errorKey?: string;
    loadMore: () => Promise<void>;
  };
}) {
  const t = useTranslations('admin.finance.transfers');
  const label = useEnumLabel();
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((tr) => (
          <CardListItem key={tr.transfer_id}>
            <p>
              <Link href={F.transfer(tr.transfer_id)}>{formatMoney(tr.amount, tr.currency)}</Link>
              {' · '}
              <DateTime iso={tr.value_date} date />
              {' · '}
              {label('admin.finance.transfers.statuses', tr.status)}
              {' · '}
              {t('bankReference', { ref: tr.bank_reference })}
              {tr.extracted_order_no
                ? ` · ${t('reference', { ref: tr.extracted_order_no })}`
                : null}
            </p>
            <p>
              {tr.sender_name ?? t('noSender')}
              {tr.sender_iban_masked ? ` · ${tr.sender_iban_masked}` : null}
            </p>
            <EvidenceStateNote purpose="transfer_receipt" state={tr.receipt_file_state} />
            <EvidenceStateNote purpose="refund_receipt" state={tr.return?.receipt_file_state} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
