'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { FiltreBos } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listOrgOrders } from '@/lib/api/generated/endpoints/orders/orders';
import type { ListOrgOrdersParams, OrderCardDTO } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/** Sipariş durumunun çip tonu (koro-design `siparisler.html`; renk tek başına anlam taşımaz, metin yanında). */
const TZ = 'Europe/Istanbul';

export const ORDER_STATUS_TONE: Partial<Record<string, DurumTonu>> = {
  awaiting_payment: 'uyari',
  in_fulfilment: 'vurgu',
  paid: 'vurgu',
  completed: 'basari',
  disputed: 'hata',
};

const col = createDataTableColumnHelper<OrderCardDTO>();

/**
 * Şirketin siparişleri (`listOrgOrders`, alıcı görünümü; WEB-013 → WEB-114 koro-design `siparisler.html` tablo):
 * Sipariş no · Durum · Verildi · Son ödeme (yalnız ödeme bekleyende) · Ödenecek · Ödenen · Model. Tutarlar Go'nun
 * alanı, yalnız biçimlenir. Devamı istemcide ham istekle (`useCursorPages`), aynı süzgeçle (durum, BE-199 etkinlik).
 * Boş: süzgeç varsa "Bu filtreyle kayıt yok." + temizle, yoksa "Henüz sipariş yok." + "Katalogu aç".
 */
export function OrderListView({
  orgId,
  filter,
  first,
  clearHref,
}: {
  orgId: string;
  filter: Pick<ListOrgOrdersParams, 'status' | 'event_id'>;
  first: CursorPage<OrderCardDTO>;
  clearHref: string;
}) {
  const t = useTranslations('purchases.orders');
  const tStatus = useTranslations('purchases.orderStatuses');
  const tCart = useTranslations('purchases.cart');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgOrders(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId);
  // Prototip "Sal 1 Ara": gün adı önce (Intl tr sırası "1 Ara Sal" olduğu için iki parça).
  const day = (iso: string) =>
    `${format.dateTime(new Date(iso), { weekday: 'short', timeZone: TZ })} ${format.dateTime(new Date(iso), { day: 'numeric', month: 'short', timeZone: TZ })}`;
  const columns = [
    col.accessor('order_no', {
      header: t('columns.orderNo'),
      meta: { rowHeader: true },
      cell: (c) => (
        <Link
          href={paths.company.order(c.row.original.order_id)}
          className="font-semibold tabular-nums"
        >
          {c.getValue()}
        </Link>
      ),
    }),
    col.accessor('status', {
      header: t('columns.status'),
      cell: (c) => (
        <DurumCipi ton={ORDER_STATUS_TONE[c.getValue()] ?? 'notr'}>
          {tStatus.has(c.getValue() as never) ? tStatus(c.getValue() as never) : c.getValue()}
        </DurumCipi>
      ),
    }),
    col.accessor('placed_at', {
      header: t('columns.placedAt'),
      cell: (c) => <time dateTime={c.getValue()}>{day(c.getValue())}</time>,
    }),
    col.accessor('expires_at', {
      header: t('columns.expiresAt'),
      enableSorting: false,
      cell: (c) => {
        const value = c.getValue();
        return c.row.original.status === 'awaiting_payment' && value ? (
          <time dateTime={value}>{day(value)}</time>
        ) : (
          <span aria-label={t('none')} className="text-muted-foreground">
            —
          </span>
        );
      },
    }),
    col.accessor('payable_amount', {
      header: t('columns.payable'),
      meta: { align: 'end' },
      cell: (c) => formatMoney(c.getValue(), c.row.original.currency),
    }),
    col.accessor('paid_amount', {
      header: t('columns.paid'),
      meta: { align: 'end' },
      cell: (c) => formatMoney(c.getValue(), c.row.original.currency),
    }),
    col.accessor('model_code', {
      header: t('columns.model'),
      enableSorting: false,
      cell: (c) => {
        const value = c.getValue();
        return value ? tCart(`modelNames.${value}`) : '—';
      },
    }),
  ];
  if (pages.items.length === 0) {
    return filter.status || filter.event_id ? (
      <FiltreBos title={t('filterEmpty')} clearHref={clearHref} />
    ) : (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link
            href={paths.offerings}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('emptyAction')}
          </Link>
        }
      />
    );
  }
  return (
    <>
      <DataTable
        caption={t('title')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(o) => o.order_id}
        rowLabel={(o) => o.order_no}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
