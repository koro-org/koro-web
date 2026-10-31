import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import type { InvoiceDTO, InvoicePartyDTO } from '@/lib/api/generated/model';
import { formatMoney, formatRateBp } from '@/lib/money';

import { awaitsReverification } from '../model';

/**
 * Faturanın ayrıntısı (`getInvoice`; WEB-012): tür, durum, belge bilgisi, düzenleyen ve alan tarafın kopyaları (Go'nun
 * verdiği alanlar; vergi numarası org rollerine Go'da maskelenir), kalemler ve Go'nun tutarları (net, KDV, tevkifat,
 * toplam, ödenecek). Eşleşmeme notu finans ekibinden. Hesap yok.
 */
export function InvoiceDetails({ invoice }: { invoice: InvoiceDTO }) {
  const t = useTranslations('invoices');
  const format = useFormatter();
  const money = (amount: number) => formatMoney(amount, invoice.currency);
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), { dateStyle: 'medium' });
  const totals = [
    ['net', invoice.net_amount],
    ['vat', invoice.vat_amount],
    ['vatWithheld', invoice.vat_withheld_amount || undefined],
    ['total', invoice.total_amount],
    ['payable', invoice.payable_amount],
  ] as const;
  return (
    <>
      <DescriptionList>
        <dt>{t('fields.kind')}</dt>
        <dd>{t(`kinds.${invoice.kind}`)}</dd>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(invoice.status)}>
            {t(`statuses.${invoice.status}`)}
          </Badge>
        </dd>
        <dt>{t('fields.issuingMode')}</dt>
        <dd>{t(`issuingModes.${invoice.issuing_mode}`)}</dd>
        <dt>{t('fields.trigger')}</dt>
        <dd>{t(`triggers.${invoice.trigger}`)}</dd>
        <dt>{t('fields.documentType')}</dt>
        <dd>{t(`documentTypes.${invoice.document_type}`)}</dd>
        {invoice.invoice_no ? (
          <>
            <dt>{t('fields.invoiceNo')}</dt>
            <dd>{invoice.invoice_no}</dd>
          </>
        ) : null}
        {invoice.issue_date ? (
          <>
            <dt>{t('fields.issueDate')}</dt>
            <dd>
              <time dateTime={invoice.issue_date}>{day(invoice.issue_date)}</time>
            </dd>
          </>
        ) : null}
        {invoice.ettn ? (
          <>
            <dt>{t('fields.ettn')}</dt>
            <dd>{invoice.ettn}</dd>
          </>
        ) : null}
        {invoice.mismatch_note ? (
          <>
            <dt>{t('fields.mismatchNote')}</dt>
            <dd>{invoice.mismatch_note}</dd>
          </>
        ) : null}
        {totals.map(([key, amount]) =>
          amount !== undefined ? (
            <div key={key}>
              <dt>{t(`fields.${key}`)}</dt>
              <dd>{money(amount)}</dd>
            </div>
          ) : null,
        )}
      </DescriptionList>
      <PartyBlock id="invoice-issuer" title={t('issuer')} party={invoice.issuer_snapshot} />
      <PartyBlock
        id="invoice-recipient"
        title={t('recipient')}
        party={invoice.recipient_snapshot}
      />
      {invoice.lines && invoice.lines.length > 0 ? (
        <SectionCard aria-labelledby="invoice-lines-title">
          <h2 id="invoice-lines-title">{t('linesTitle')}</h2>
          <ol className="mb-4 list-none divide-y rounded-lg border p-0 [&>li]:px-4 [&>li]:py-3">
            {invoice.lines.map((line) => (
              <li key={line.position}>
                <p>{line.description}</p>
                <DescriptionList>
                  <dt>{t('fields.quantity')}</dt>
                  <dd>{line.quantity}</dd>
                  <dt>{t('fields.unitPrice')}</dt>
                  <dd>{money(line.unit_price_amount)}</dd>
                  <dt>{t('fields.vatRate')}</dt>
                  <dd>{formatRateBp(line.vat_rate_bp)}</dd>
                  <dt>{t('fields.net')}</dt>
                  <dd>{money(line.net_amount)}</dd>
                  <dt>{t('fields.vat')}</dt>
                  <dd>{money(line.vat_amount)}</dd>
                  {line.vat_withheld_amount ? (
                    <>
                      <dt>{t('fields.vatWithheld')}</dt>
                      <dd>{money(line.vat_withheld_amount)}</dd>
                    </>
                  ) : null}
                  <dt>{t('fields.total')}</dt>
                  <dd>{money(line.total_amount)}</dd>
                </DescriptionList>
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : null}
    </>
  );
}

function PartyBlock({ id, title, party }: { id: string; title: string; party: InvoicePartyDTO }) {
  const t = useTranslations('invoices.fields');
  const address = party.address
    ? [party.address.line1, party.address.district, party.address.city, party.address.postal_code]
        .filter(Boolean)
        .join(', ')
    : '';
  return (
    <SectionCard aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <DescriptionList>
        <dt>{t('title')}</dt>
        <dd>{party.title}</dd>
        {party.tax_office ? (
          <>
            <dt>{t('taxOffice')}</dt>
            <dd>{party.tax_office}</dd>
          </>
        ) : null}
        {party.tax_no ? (
          <>
            <dt>{t('taxNo')}</dt>
            <dd>{party.tax_no}</dd>
          </>
        ) : null}
        {address ? (
          <>
            <dt>{t('address')}</dt>
            <dd>{address}</dd>
          </>
        ) : null}
      </DescriptionList>
    </SectionCard>
  );
}

/**
 * Reddedilen PDF'i yenilenmiş faturanın notu (BE-154b, BE-159; alıcı ve satıcı org sayfaları): kesilmiş faturada finans
 * yeni PDF'i henüz doğrulamadıysa (`verified_at` yok) "yeniden doğrulama bekliyor" uyarısı, doğruladıysa nötr not.
 */
export function InvoicePdfReplacedNote({
  invoice,
}: {
  invoice: Pick<InvoiceDTO, 'status' | 'pdf_replaced_at' | 'verified_at'>;
}) {
  const t = useTranslations('invoices');
  if (!invoice.pdf_replaced_at) return null;
  if (awaitsReverification(invoice)) {
    return (
      <Notice variant="warning" role="status">
        {t('reverifyPending')}
      </Notice>
    );
  }
  return <Notice>{t(invoice.verified_at ? 'pdfReplacedVerified' : 'pdfReplaced')}</Notice>;
}
