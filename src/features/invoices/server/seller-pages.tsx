import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { Ikincil, PanelBant, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import {
  getGetInvoiceUrl,
  getListOrgInvoicesUrl,
  type getInvoiceResponse,
  type listOrgInvoicesResponse,
} from '@/lib/api/generated/endpoints/billing/billing';
import { isUuid } from '@/lib/ids';

import {
  InvoicePdfDownload,
  InvoiceUploadForm,
  ReplaceInvoicePdf,
} from '../components/invoice-actions';
import { InvoiceDetails, InvoicePdfReplacedNote } from '../components/invoice-details';
import { InvoiceListView } from '../components/invoice-list';
import {
  canReplaceInvoicePdf,
  canUploadInvoice,
  DIRECTION_PARAM,
  INVOICE_DIRECTIONS,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  invoiceBelongsTo,
  KIND_PARAM,
} from '../model';

/**
 * Satıcı org'un faturaları (WEB-012; kulüp ve üniversite panelleri ortak, WEB-031; alıcı şirketin sayfaları ayrı,
 * WEB-013). Bileşen değil işlevdir: okumalar sayfanın `guardOrgPage`'i içinde beklenir. Fatura satıcı kulübün
 * yöneticisine ve üniversite temsilcisine açıktır (03 §5.18 S; kariyer merkezine Go 403 döner, gezinmede yok).
 */

/** Faturalar (`listOrgInvoices`): yön, tür ve durum süzgeçleri (Go'nun enum değerleri). */
export async function renderSellerInvoices(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const direction = enumParam(search, DIRECTION_PARAM, INVOICE_DIRECTIONS);
  const kind = enumParam(search, KIND_PARAM, INVOICE_KINDS);
  const status = enumParam(search, STATUS_PARAM, INVOICE_STATUSES);
  const filter = {
    ...(direction ? { direction } : {}),
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
  };
  const [t, first] = await Promise.all([
    getTranslations('invoices'),
    fetchMine<listOrgInvoicesResponse>(
      getListOrgInvoicesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
    ),
  ]);
  const query = { [DIRECTION_PARAM]: direction, [KIND_PARAM]: kind, [STATUS_PARAM]: status };
  return (
    <KurumListeSayfasi>
      <PanelBaslik>{t('title')}</PanelBaslik>
      <Ikincil>{t('intro')}</Ikincil>
      <FilterNav
        label={t('directionFilter')}
        path={ctx.paths.invoices}
        name={DIRECTION_PARAM}
        current={direction}
        query={query}
        options={[
          { label: t('allDirections') },
          ...INVOICE_DIRECTIONS.map((value) => ({ value, label: t(`directions.${value}`) })),
        ]}
      />
      <FilterNav
        chips
        label={t('kindFilter')}
        path={ctx.paths.invoices}
        name={KIND_PARAM}
        current={kind}
        query={query}
        options={[
          { label: t('allKinds') },
          ...INVOICE_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) })),
        ]}
      />
      <FilterNav
        chips
        label={t('statusFilter')}
        path={ctx.paths.invoices}
        name={STATUS_PARAM}
        current={status}
        query={query}
        options={[
          { label: t('allStatuses') },
          ...INVOICE_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
        ]}
      />
      <InvoiceListView orgId={ctx.orgId} kind={ctx.kind} filter={filter} first={first} />
    </KurumListeSayfasi>
  );
}

/**
 * Fatura ayrıntısı (`getInvoice`): PDF indirme (belge varsa) ve satıcının kestiği planlı faturanın belge yüklemesi
 * (k29, ipucu). Başka org'un faturası bu panelde 404 (adres tutarlılığı; yetki Go'da). PDF reddedilmişse rozet; düzenleyen
 * org yeniden yükler (BE-154b, `ReplaceInvoicePdf` org adına); yenilenmiş PDF'in notu (`pdf_replaced_at`;
 * `verified_at` yoksa yeniden doğrulama bekliyor, BE-159).
 */
export async function renderSellerInvoice(ctx: OrgContext, invoiceId: string): Promise<ReactNode> {
  if (!isUuid(invoiceId)) notFound();
  const [t, invoice] = await Promise.all([
    getTranslations('invoices'),
    fetchMine<getInvoiceResponse>(getGetInvoiceUrl(invoiceId), { missing: [404] }),
  ]);
  if (!invoice || !invoiceBelongsTo(invoice, ctx.orgId)) notFound();
  const uploadable = canUploadInvoice(invoice, ctx.orgId);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t(`kinds.${invoice.kind}`)}</PanelBaslik>
        <InvoiceDetails invoice={invoice} />
        {invoice.has_pdf ? (
          <EvidenceFile
            purpose="invoice_pdf"
            state={invoice.pdf_file_state}
            download={<InvoicePdfDownload invoiceId={invoice.invoice_id} />}
            replace={
              canReplaceInvoicePdf(invoice, ctx.orgId) ? (
                <ReplaceInvoicePdf invoiceId={invoice.invoice_id} orgId={ctx.orgId} />
              ) : undefined
            }
          />
        ) : null}
        <InvoicePdfReplacedNote invoice={invoice} />
        {invoice.has_pdf && invoice.status === 'planned' ? (
          <PanelBant>{t('awaitingVerification')}</PanelBant>
        ) : null}
        {uploadable ? <InvoiceUploadForm orgId={ctx.orgId} invoiceId={invoice.invoice_id} /> : null}
      </PanelSayfa>
    </main>
  );
}
