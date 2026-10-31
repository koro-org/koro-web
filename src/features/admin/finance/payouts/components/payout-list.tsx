'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import { Link } from '@/i18n/navigation';
import { adminListPayouts } from '@/lib/api/generated/endpoints/ledger/ledger';
import type { AdminListPayoutsParams, PayoutAdminDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../../components/actor-ref';
import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { payoutSteps } from '../../four-eyes';
import { mappedPage, type PayoutAdminView, toPayoutAdminView } from '../../view';

/**
 * Hakediş ödemeleri (`adminListPayouts`, en yeni önce; WEB-017). Satır: Go'nun tutarı, alıcı unvan + maskeli IBAN
 * (dondurulan hesap), durum, oluşturan ve onay bekleyen adımın kimde olduğu; reddedilmiş/taranmamış dekont notu
 * (BE-154). Adımlar ve dekontu yeniden yükleme ayrıntı sayfasında.
 */
const F = ADMIN_PATHS.finance;

export function PayoutListView({
  params,
  first,
  me,
}: {
  params: AdminListPayoutsParams;
  first: CursorPage<PayoutAdminView>;
  me: string;
}) {
  const t = useTranslations('admin.finance.payouts');
  const tStatus = useTranslations('payouts.statuses');
  const tWaiting = useTranslations('admin.finance.common.waiting');
  const pages = useCursorPages<PayoutAdminView>(first, (cursor) =>
    mappedPage<PayoutAdminDTO, PayoutAdminView>(
      adminListPayouts({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
      toPayoutAdminView,
    ),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((p) => {
          const waiting = payoutSteps(p, me).waiting;
          return (
            <CardListItem key={p.payout_id}>
              <p>
                <Link href={F.payout(p.payout_id)}>{formatMoney(p.amount, p.currency)}</Link>
                {' · '}
                {tStatus(p.status)}
                {' · '}
                {t('account', { holder: p.holder_snapshot, iban: p.iban_masked })}
              </p>
              <p>
                {t('createdBy')} <ActorRef userId={p.created_by} me={me} /> ·{' '}
                <DateTime iso={p.created_at} />
                {waiting ? ` · ${tWaiting(waiting)}` : null}
              </p>
              <EvidenceStateNote purpose="payout_receipt" state={p.receipt_file_state} />
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
