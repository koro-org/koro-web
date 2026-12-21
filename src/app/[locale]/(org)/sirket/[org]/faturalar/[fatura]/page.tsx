import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { InvoicePdfDownload } from '@/features/invoices/components/invoice-actions';
import {
  InvoiceDetails,
  InvoicePdfReplacedNote,
} from '@/features/invoices/components/invoice-details';
import { invoiceBelongsTo } from '@/features/invoices/model';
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
 * Fatura ayrıntısı (WEB-013; `getInvoice`, WEB-012'nin ortak bileşenleri): alıcı şirket yalnız okur ve PDF'i indirir
 * (belge yüklemesi satıcının; k29). Başka org'un faturası bu panelde 404 (adres tutarlılığı; yetki Go'da). PDF
 * reddedilmişse rozet (satıcı yeniden yükler, BE-154b); yenilenen PDF'i finans doğrulayana dek Go 409 döner ve sayfa
 * "yeniden doğrulama bekliyor" der (`verified_at`, BE-159).
 */
export default async function Page({ params }: OrgRouteParams<{ fatura: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { fatura } = await params;
  if (!isUuid(fatura)) notFound();
  return guardOrgPage(async () => {
    const [t, tCompany, invoice] = await Promise.all([
      getTranslations('invoices'),
      getTranslations('purchases.invoices'),
      fetchMine<getInvoiceResponse>(getGetInvoiceUrl(fatura), { missing: [404] }),
    ]);
    if (!invoice || !invoiceBelongsTo(invoice, ctx.orgId)) notFound();
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.invoices, label: tCompany('back') }}>
            {t(`kinds.${invoice.kind}`)}
          </PanelBaslik>
          <InvoiceDetails invoice={invoice} />
          {invoice.has_pdf && invoice.status === 'issued' ? (
            <EvidenceFile
              purpose="invoice_pdf"
              state={invoice.pdf_file_state}
              download={<InvoicePdfDownload invoiceId={invoice.invoice_id} />}
            />
          ) : null}
          <InvoicePdfReplacedNote invoice={invoice} />
        </PanelSayfa>
      </main>
    );
  });
}
