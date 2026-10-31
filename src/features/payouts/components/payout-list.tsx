'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgPayouts } from '@/lib/api/generated/endpoints/ledger/ledger';
import type { PayoutList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { type PayoutView, toPayoutView } from '../view';

/**
 * Hakediş ödemeleri (`listOrgPayouts`, en yeni önce; WEB-012; 03 §5.17 `ledger.payout.list`). Ödemeyi finans ekibi
 * oluşturur, farklı bir kişi onaylar (dört göz), EFT'den sonra dekontla "ödendi" işaretlenir; satıcı org izler. İlk sayfa
 * sunucuda görünüm modeline çevrilmiş gelir (dekont adresi yok); devam sayfaları da aynı eşlemeden geçer.
 */
export function PayoutListView({
  orgId,
  kind,
  first,
}: {
  orgId: string;
  kind: PanelKind;
  first: { items: PayoutView[]; next_cursor?: string };
}) {
  const t = useTranslations('payouts');
  const format = useFormatter();
  const pages = useCursorPages(first, async (cursor) => {
    const response = await listOrgPayouts(orgId, { limit: ORG_PAGE_SIZE, cursor });
    if (response.status !== 200) return response;
    const page: PayoutList = response.data;
    return { ...response, data: { ...page, items: page.items.map(toPayoutView) } };
  });
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((p) => (
          <CardListItem key={p.payout_id}>
            <article aria-labelledby={`payout-${p.payout_id}`}>
              <h3 id={`payout-${p.payout_id}`}>
                <Link href={orgPanelPaths(kind, orgId).payout(p.payout_id)}>
                  {t('rowTitle', {
                    amount: formatMoney(p.amount, p.currency),
                    date: format.dateTime(new Date(p.created_at), { dateStyle: 'medium' }),
                  })}
                </Link>
              </h3>
              <DescriptionList>
                <dt>{t('fields.status')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(p.status)}>{t(`statuses.${p.status}`)}</Badge>
                </dd>
                <dt>{t('fields.account')}</dt>
                <dd>
                  {t('fields.accountValue', { holder: p.holder_snapshot, iban: p.iban_masked })}
                </dd>
                {p.paid_at ? (
                  <>
                    <dt>{t('fields.paidAt')}</dt>
                    <dd>
                      <time dateTime={p.paid_at}>
                        {format.dateTime(new Date(p.paid_at), { dateStyle: 'medium' })}
                      </time>
                    </dd>
                  </>
                ) : null}
              </DescriptionList>
              <EvidenceStateNote purpose="payout_receipt" state={p.receipt_file_state} />
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
