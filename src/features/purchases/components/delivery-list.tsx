'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { LoadMore } from '@/components/load-more';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { listOrgPurchaseLines } from '@/lib/api/generated/endpoints/orders/orders';
import type { PurchaseLineDTO } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';

import type { DeliveryFilter } from '../delivery';
import { ORDER_STATUS_TONE } from './order-list';

/** Aynı siparişte farklı teslim durumları olabilir. Her satır kendi kalemini siparişte açar. */
export function DeliveryListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: DeliveryFilter;
  first: CursorPage<PurchaseLineDTO>;
}) {
  const t = useTranslations('purchases');
  const delivery = useTranslations('company.insights.teslimDurumu');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId);
  const pages = useCursorPages(first, (cursor) =>
    listOrgPurchaseLines(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  if (!pages.items.length) return <p>{t('orders.delivery.empty')}</p>;
  return (
    <>
      <Table>
        <TableCaption className="sr-only">
          {t(`orders.delivery.${filter.fulfillment_status}`)}
        </TableCaption>
        <TableHead>
          <tr>
            <TableHeader>{t('order.columns.package')}</TableHeader>
            <TableHeader>{t('order.columns.fulfillment')}</TableHeader>
            <TableHeader>{t('orders.columns.orderNo')}</TableHeader>
            <TableHeader>{t('orders.statusFilter')}</TableHeader>
            <TableHeader>{t('orders.columns.placedAt')}</TableHeader>
          </tr>
        </TableHead>
        <TableBody>
          {pages.items.map((line) => {
            const anchor = line.fulfillment_status === 'marked' ? 'onay' : 'kalem';
            return (
              <TableRow key={line.line_id}>
                <TableRowHeader>
                  <Link href={`${paths.company.order(line.order_id)}#${anchor}-${line.line_id}`}>
                    {line.title_snapshot}
                  </Link>
                </TableRowHeader>
                <TableCell label={t('order.columns.fulfillment')}>
                  {delivery(line.fulfillment_status)}
                </TableCell>
                <TableCell label={t('orders.columns.orderNo')}>{line.order_no}</TableCell>
                <TableCell label={t('orders.statusFilter')}>
                  <DurumCipi ton={ORDER_STATUS_TONE[line.order_status] ?? 'notr'}>
                    {t(`orderStatuses.${line.order_status}`)}
                  </DurumCipi>
                </TableCell>
                <TableCell label={t('orders.columns.placedAt')}>
                  <time dateTime={line.placed_at}>
                    {format.dateTime(new Date(line.placed_at), {
                      dateStyle: 'medium',
                      timeZone: 'Europe/Istanbul',
                    })}
                  </time>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <LoadMore pages={pages} />
    </>
  );
}
