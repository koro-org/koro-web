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

/** Faturanın bu org'la ilgisi (adres tutarlılığı): düzenleyen ya da alan bu org; org bilgisi yoksa Go'ya güvenilir. */
export function invoiceBelongsTo(
  invoice: Pick<InvoiceDTO, 'issuer_org_id' | 'recipient_org_id'>,
  orgId: string,
): boolean {
  const orgs = [invoice.issuer_org_id, invoice.recipient_org_id].filter(Boolean);
  return orgs.length === 0 || orgs.includes(orgId);
}
