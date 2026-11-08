'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgOrders } from '@/lib/api/generated/endpoints/orders/orders';
import type { ListOrgOrdersParams, OrderCardDTO } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirketin siparişleri (`listOrgOrders`, alıcı görünümü; WEB-013): referans, durum, Go'nun ödenecek/ödenen tutarları.
 * Devamı istemcide ham istekle (`useCursorPages`), aynı süzgeçle (durum, BE-199 etkinlik): imleç süzgece bağlı, süzgeç
 * değişince yeni ilk sayfa sunucudan gelir ve eklenen sayfalar sıfırlanır.
 */
export function OrderListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: Pick<ListOrgOrdersParams, 'status' | 'event_id'>;
  first: CursorPage<OrderCardDTO>;
}) {
  const t = useTranslations('purchases.orders');
  const tStatus = useTranslations('purchases.orderStatuses');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgOrders(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId).company;
  if (pages.items.length === 0) {
    return <EmptyState title={filter.event_id ? t('emptyEvent') : t('empty')} />;
  }
  return (
    <>
      <CardList>
        {pages.items.map((o) => (
          <CardListItem key={o.order_id}>
            <p>
              <Link href={paths.order(o.order_id)}>{t('orderNo', { no: o.order_no })}</Link> ·{' '}
              {tStatus.has(o.status as never) ? tStatus(o.status as never) : o.status}
            </p>
            <p>
              {t('placedAt', {
                date: format.dateTime(new Date(o.placed_at), { dateStyle: 'medium' }),
              })}{' '}
              · {t('payable', { amount: formatMoney(o.payable_amount, o.currency) })} ·{' '}
              {t('paid', { amount: formatMoney(o.paid_amount, o.currency) })}
            </p>
            <p>{o.buyer_title}</p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
