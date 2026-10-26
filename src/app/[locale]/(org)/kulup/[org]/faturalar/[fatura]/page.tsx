import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import {
  InvoicePdfDownload,
  InvoiceUploadForm,
} from '@/features/invoices/components/invoice-actions';
import { InvoiceDetails } from '@/features/invoices/components/invoice-details';
import { canUploadInvoice, invoiceBelongsTo } from '@/features/invoices/model';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetInvoiceUrl,
  type getInvoiceResponse,
} from '@/lib/api/generated/endpoints/billing/billing';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('invoice');

/**
 * Fatura ayrıntısı (`getInvoice`; WEB-012): PDF indirme (belge varsa) ve satıcının kestiği planlı faturanın belge
 * yüklemesi (k29, ipucu). Başka org'un faturası bu panelde 404 (adres tutarlılığı; yetki Go'da).
 */
export default async function Page({ params }: OrgRouteParams<{ fatura: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { fatura } = await params;
  if (!isUuid(fatura)) notFound();
  return guardOrgPage(async () => {
    const [t, invoice] = await Promise.all([
      getTranslations('invoices'),
      fetchMine<getInvoiceResponse>(getGetInvoiceUrl(fatura), { missing: [404] }),
    ]);
    if (!invoice || !invoiceBelongsTo(invoice, ctx.orgId)) notFound();
    const uploadable = canUploadInvoice(invoice, ctx.orgId);
    return (
      <main id="main">
        <h1>{t(`kinds.${invoice.kind}`)}</h1>
        <InvoiceDetails invoice={invoice} />
        {invoice.has_pdf ? <InvoicePdfDownload invoiceId={invoice.invoice_id} /> : null}
        {invoice.has_pdf && invoice.status === 'planned' ? (
          <p>{t('awaitingVerification')}</p>
        ) : null}
        {uploadable ? <InvoiceUploadForm orgId={ctx.orgId} invoiceId={invoice.invoice_id} /> : null}
      </main>
    );
  });
}
