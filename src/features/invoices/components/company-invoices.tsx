'use client';

import { DownloadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { FiltreBos, ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { listOrgInvoices } from '@/lib/api/generated/endpoints/billing/billing';
import type { InvoiceDTO, InvoiceList, ListOrgInvoicesParams } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';

import { openInvoicePdf } from './invoice-actions';
import { orgPanelPaths } from '@/lib/routes';

/** Fatura durumunun çip tonu ve simgesi (koro-design `finans.html`): metin durumu söyler, renk tek başına değil. */
const TONE: Partial<Record<string, { ton: DurumTonu; simge?: 'onay' | 'saat' | 'hata' }>> = {
  issued: { ton: 'basari', simge: 'onay' },
  planned: { ton: 'notr', simge: 'saat' },
  queued: { ton: 'notr', simge: 'saat' },
  provider_pending: { ton: 'notr', simge: 'saat' },
  failed: { ton: 'hata', simge: 'hata' },
  mismatch: { ton: 'uyari' },
  cancelled: { ton: 'notr' },
};

/** PDF sütununun hâli: indirilebilir, hazırlanıyor (kesildi ama belge yok ya da taranıyor) ya da yok. */
export function invoicePdfState(
  i: Pick<InvoiceDTO, 'status' | 'has_pdf' | 'pdf_file_state'>,
): 'download' | 'preparing' | 'none' {
  if (i.status !== 'issued') return 'none';
  if (i.has_pdf && i.pdf_file_state !== 'pending' && i.pdf_file_state !== 'rejected') {
    return 'download';
  }
  return 'preparing';
}

const col = createDataTableColumnHelper<InvoiceDTO>();

/**
 * Şirketin faturaları (`listOrgInvoices`; WEB-013 → WEB-114 koro-design `finans.html` "Faturalar"): No · Tür · Durum ·
 * Toplam (net) · KDV · Ödenecek · PDF. Tutarlar Go'nun alanları, yalnız biçimlenir (web toplamaz). PDF yalnız tıklanınca
 * imzalı adresle açılır (`openSignedDownload`, önbelleksiz). Devamı istemcide ham istekle, aynı süzgeçle.
 */
export function CompanyInvoiceTable({
  orgId,
  filter,
  first,
  clearHref,
}: {
  orgId: string;
  filter: Pick<ListOrgInvoicesParams, 'direction' | 'kind' | 'status'>;
  first: InvoiceList;
  clearHref: string;
}) {
  const t = useTranslations('company.finance');
  const tInv = useTranslations('invoices');
  const pages = useCursorPages(first, (cursor) =>
    listOrgInvoices(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId);
  const kindLabel = (kind: string) =>
    t.has(`kinds.${kind}` as never)
      ? t(`kinds.${kind}` as never)
      : tInv.has(`kinds.${kind}` as never)
        ? tInv(`kinds.${kind}` as never)
        : kind;
  const statusLabel = (status: string) =>
    t.has(`statuses.${status}` as never)
      ? t(`statuses.${status}` as never)
      : tInv.has(`statuses.${status}` as never)
        ? tInv(`statuses.${status}` as never)
        : status;
  const money = (value: number, i: InvoiceDTO) => formatMoney(value, i.currency);
  const columns = [
    col.accessor('invoice_no', {
      header: t('columns.no'),
      meta: { rowHeader: true },
      cell: (c) => (
        <Link
          href={paths.invoice(c.row.original.invoice_id)}
          className="font-semibold tabular-nums"
        >
          {c.getValue() ?? t('noNumber')}
        </Link>
      ),
    }),
    col.accessor('kind', { header: t('columns.kind'), cell: (c) => kindLabel(c.getValue()) }),
    col.accessor('status', {
      header: t('columns.status'),
      cell: (c) => {
        const tone = TONE[c.getValue()];
        return (
          <DurumCipi ton={tone?.ton ?? 'notr'} {...(tone?.simge ? { simge: tone.simge } : {})}>
            {statusLabel(c.getValue())}
          </DurumCipi>
        );
      },
    }),
    col.accessor('net_amount', {
      header: t('columns.total'),
      meta: { align: 'end' },
      cell: (c) => money(c.getValue(), c.row.original),
    }),
    col.accessor('vat_amount', {
      header: t('columns.vat'),
      meta: { align: 'end' },
      cell: (c) => money(c.getValue(), c.row.original),
    }),
    col.accessor('payable_amount', {
      header: t('columns.payable'),
      meta: { align: 'end' },
      cell: (c) => money(c.getValue(), c.row.original),
    }),
    col.display({
      id: 'pdf',
      header: t('columns.pdf'),
      meta: { label: t('columns.pdf') },
      cell: (c) => {
        const invoice = c.row.original;
        const state = invoicePdfState(invoice);
        if (state === 'download') {
          return (
            <ProblemAudienceProvider audience="party">
              <PdfDownload
                invoiceId={invoice.invoice_id}
                label={invoice.invoice_no ?? kindLabel(invoice.kind)}
              />
            </ProblemAudienceProvider>
          );
        }
        return (
          <span className={ikincilClassName}>
            {state === 'preparing' ? t('pdfPreparing') : t('pdfNone')}
          </span>
        );
      },
    }),
  ];
  if (pages.items.length === 0) {
    return filter.direction || filter.kind || filter.status ? (
      <FiltreBos title={t('filterEmpty')} clearHref={clearHref} />
    ) : (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link
            href={paths.company.orders}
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
        caption={t('tableCaption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(i) => i.invoice_id}
        rowLabel={(i) => i.invoice_no ?? kindLabel(i.kind)}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}

/** "PDF indir" (`downloadInvoicePdf`): ≤ 5 dk imzalı adres yalnız tıklanınca; hata düğmenin altında. */
function PdfDownload({ invoiceId, label }: { invoiceId: string; label: string }) {
  const t = useTranslations('company.finance');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        aria-disabled={action.blocked || undefined}
        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        onClick={() => {
          if (action.blocked) return;
          void action.run(() => openInvoicePdf(invoiceId));
        }}
      >
        <DownloadIcon aria-hidden="true" />
        {t('pdfDownload')}
        <span className="sr-only">: {label}</span>
      </button>
      {action.errorKey ? (
        <span role="alert" className="panel-govde-kucuk text-destructive">
          {tk(action.errorKey)}
        </span>
      ) : null}
    </span>
  );
}
