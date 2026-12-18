'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { FiltreBos } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Link } from '@/i18n/navigation';
import { listOrgRefundRequests } from '@/lib/api/generated/endpoints/payments/payments';
import type { ListOrgRefundRequestsParams, RefundRequestDTO } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { mappedPage } from '@/lib/api/pages';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

import { type RefundRequestRow, toRefundRequestRow } from '../model';
import { WithdrawRefundRequest } from './refund-request-actions';

/** Talep durumunun çipi: renk + simge + yazı (koro-design `iadeler.html`). */
export const REFUND_STATUS: Record<
  RefundRequestRow['status'],
  { ton: DurumTonu; simge: 'saat' | 'bilgi' | 'onay' | 'eksi' | 'uyari' }
> = {
  open: { ton: 'uyari', simge: 'saat' },
  in_review: { ton: 'vurgu', simge: 'bilgi' },
  accepted: { ton: 'basari', simge: 'onay' },
  rejected: { ton: 'hata', simge: 'uyari' },
  withdrawn: { ton: 'notr', simge: 'eksi' },
};

const col = createDataTableColumnHelper<RefundRequestRow>();

/**
 * Alıcı şirketin iade talepleri tablosu (`listOrgRefundRequests`, en yeni önce; WEB-024 → WEB-114 koro-design
 * `iadeler.html`): Talep (ayrıntıya) · Sipariş · Kalem · Tutar (Go'nun kuruşu) · Durum · Tarih · açık talepte onaylı
 * "Talebi geri çek" (yönetici ipucu). İlk sayfa sunucuda satır görünümüne çevrilmiş gelir (izin listeli
 * `toRefundRequestRow`: açıklama ve IBAN yok), devamı ham istekle.
 */
export function BuyerRefundTable({
  orgId,
  params,
  first,
  pageSize,
  admin,
  clearHref,
}: {
  orgId: string;
  params: ListOrgRefundRequestsParams;
  first: CursorPage<RefundRequestRow>;
  pageSize: number;
  admin: boolean;
  clearHref: string;
}) {
  const t = useTranslations('refundRequests');
  const format = useFormatter();
  const pages = useCursorPages<RefundRequestRow>(first, (cursor) =>
    mappedPage<RefundRequestDTO, RefundRequestRow>(
      listOrgRefundRequests(orgId, { ...params, limit: pageSize, cursor }),
      toRefundRequestRow,
    ),
  );
  const paths = orgPanelPaths('company', orgId).company;
  if (pages.items.length === 0) {
    return params.status || params.pending ? (
      <FiltreBos title={t('list.filterEmpty')} clearHref={clearHref} />
    ) : (
      <BosDurum
        kind="start"
        title={t('buyer.empty')}
        description={t('buyer.emptyBody')}
        action={
          <Link
            href={paths.orders}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('buyer.emptyAction')}
          </Link>
        }
      />
    );
  }
  const columns = [
    col.accessor('refund_request_id', {
      header: t('list.columns.request'),
      meta: { rowHeader: true },
      enableSorting: false,
      cell: (c) => (
        <Link
          href={paths.refundRequest(c.getValue())}
          className="font-semibold text-primary tabular-nums underline underline-offset-4"
        >
          {c.getValue().slice(0, 8).toUpperCase()}
          <span className="sr-only"> {t('list.detailSr')}</span>
        </Link>
      ),
    }),
    col.accessor('order_no', {
      header: t('fields.order'),
      cell: (c) => <span className="tabular-nums">{c.getValue()}</span>,
    }),
    col.accessor('line_title', { header: t('fields.line') }),
    col.accessor('amount', {
      header: t('list.columns.amount'),
      meta: { align: 'end' },
      cell: (c) => formatMoney(c.getValue(), c.row.original.currency),
    }),
    col.accessor('status', {
      header: t('fields.status'),
      cell: (c) => {
        const s = REFUND_STATUS[c.getValue()];
        return (
          <DurumCipi ton={s.ton} simge={s.simge}>
            {t(`statuses.${c.getValue()}`)}
          </DurumCipi>
        );
      },
    }),
    col.accessor('requested_at', {
      header: t('list.columns.date'),
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {format.dateTime(new Date(c.getValue()), { dateStyle: 'long' })}
        </time>
      ),
    }),
    col.display({
      id: 'eylem',
      // Prototipte sütun başlığı yalnız ekran okuyucuya ("Eylemler").
      header: () => <span className="sr-only">{t('list.columns.action')}</span>,
      meta: { label: t('list.columns.action') },
      cell: (c) =>
        admin && c.row.original.status === 'open' ? (
          <WithdrawRefundRequest refundRequestId={c.row.original.refund_request_id} />
        ) : (
          <span aria-label={t('list.noAction')} className="text-muted-foreground">
            —
          </span>
        ),
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('buyer.listTitle')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(r) => r.refund_request_id}
        rowLabel={(r) => r.line_title}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
