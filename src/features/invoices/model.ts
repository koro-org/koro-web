import {
  type InvoiceDTO,
  ListOrgInvoicesDirection,
  ListOrgInvoicesKind,
  ListOrgInvoicesStatus,
} from '@/lib/api/generated/model';

/**
 * Faturalar (WEB-012; saf, birim testli). Süzgeçler Go'nun enum değerleri (Türkçe parametre adları); tutar hesabı yok.
 */
export const DIRECTION_PARAM = 'yon';
export const KIND_PARAM = 'tur';

export const INVOICE_DIRECTIONS = Object.values(ListOrgInvoicesDirection);
export const INVOICE_KINDS = Object.values(ListOrgInvoicesKind);
export const INVOICE_STATUSES = Object.values(ListOrgInvoicesStatus);

/**
 * Bu org faturanın belgesini yükleyebilir mi (ipucu; 03 k29, `uploadInvoice` açıklaması): satıcının kestiği
 * (`seller_uploaded`) ve düzenleyeni bu org olan, belgesi henüz yüklenmemiş planlı ya da eşleşmediği bulunmuş fatura.
 * Karar Go'nun (409 `billing.invalid_state`).
 */
export function canUploadInvoice(
  invoice: Pick<InvoiceDTO, 'issuing_mode' | 'issuer_org_id' | 'status' | 'has_pdf'>,
  orgId: string,
): boolean {
  if (invoice.issuing_mode !== 'seller_uploaded' || invoice.issuer_org_id !== orgId) return false;
  return invoice.status === 'mismatch' || (invoice.status === 'planned' && !invoice.has_pdf);
}

/** PDF'i yüklenen fatura türleri (sağlayıcının ve Koro adına kesilenlerin yüklenmiş PDF'i yok; Go 409). */
const UPLOADED_MODES: readonly string[] = ['seller_uploaded', 'manual_upload'];

/**
 * Faturanın reddedilmiş PDF'i yenilenebilir mi (ipucu; `replaceInvoicePdf`, BE-154b): yüklenmiş PDF'li, doğrulama
 * bekleyen ya da kesilmiş fatura. Karar Go'nun (409 `billing.invalid_state`, `files.not_rejected`).
 */
export function invoicePdfReplaceable(
  invoice: Pick<InvoiceDTO, 'status' | 'has_pdf' | 'issuing_mode' | 'pdf_file_state'>,
): boolean {
  return (
    invoice.pdf_file_state === 'rejected' &&
    invoice.has_pdf &&
    UPLOADED_MODES.includes(invoice.issuing_mode) &&
    (invoice.status === 'planned' || invoice.status === 'issued')
  );
}

/**
 * Kesilmiş faturanın yenilenen PDF'i yeniden doğrulama bekliyor (BE-154b): `pdf_replaced_at` dolu, `verified_at` boş.
 * Org görünümü `verified_at`'i BE-159'dan beri taşır; finans kuyruğu (`invoiceSteps`) ile org fatura sayfası ortak.
 */
export function awaitsReverification(
  i: Pick<InvoiceDTO, 'status' | 'pdf_replaced_at' | 'verified_at'>,
): boolean {
  return i.status === 'issued' && i.pdf_replaced_at !== undefined && i.verified_at === undefined;
}

/** Bu org reddedilmiş PDF'i yenileyebilir mi (ipucu; k29): satıcının kestiği ve düzenleyeni bu org olan fatura. */
export function canReplaceInvoicePdf(
  invoice: Pick<
    InvoiceDTO,
    'status' | 'has_pdf' | 'issuing_mode' | 'pdf_file_state' | 'issuer_org_id'
  >,
  orgId: string,
): boolean {
  return (
    invoice.issuing_mode === 'seller_uploaded' &&
    invoice.issuer_org_id === orgId &&
    invoicePdfReplaceable(invoice)
  );
}

/** Faturanın bu org'la ilgisi (adres tutarlılığı): düzenleyen ya da alan bu org; org bilgisi yoksa Go'ya güvenilir. */
export function invoiceBelongsTo(
  invoice: Pick<InvoiceDTO, 'issuer_org_id' | 'recipient_org_id'>,
  orgId: string,
): boolean {
  const orgs = [invoice.issuer_org_id, invoice.recipient_org_id].filter(Boolean);
  return orgs.length === 0 || orgs.includes(orgId);
}
