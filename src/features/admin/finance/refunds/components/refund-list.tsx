'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { LoadMore } from '@/components/load-more';
import type { ReauthKind } from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminListRefunds } from '@/lib/api/generated/endpoints/payments/payments';
import type { AdminListRefundsParams, RefundDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { mappedPage, type RefundView, toRefundView } from '../../view';
import { RefundCard } from './refund-card';

/**
 * İadeler (`adminListRefunds`, en yeni önce; WEB-017). İlk sayfa sunucuda görünüm modeline çevrilmiş gelir (hedef IBAN
 * maskeli), devamı tarayıcıdan ham istekle ve yine eşlenerek (`mappedPage`; imleç URL'de değil, önbellek yok). Adım
 * sonrası durum iletisi yazılır ve sayfa sunucuda yeniden okunur.
 */
export function RefundListView({
  params,
  first,
  me,
  roles,
  reauth,
}: {
  params: AdminListRefundsParams;
  first: CursorPage<RefundView>;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.refunds');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<RefundView>(first, (cursor) =>
    mappedPage<RefundDTO, RefundView>(
      adminListRefunds({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
      toRefundView,
    ),
  );
  return (
    <>
      <p role="status">{notice}</p>
      {pages.items.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {pages.items.map((r) => (
          <li key={r.refund_id}>
            <RefundCard
              refund={r}
              me={me}
              roles={roles}
              reauth={reauth}
              onDone={(step, result) => {
                setNotice(
                  'clawback_amount' in result && result.clawback_amount > 0
                    ? t('results.completeClawback', {
                        amount: formatMoney(result.clawback_amount, result.currency),
                      })
                    : t(`results.${step}`),
                );
                router.refresh();
              }}
            />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
