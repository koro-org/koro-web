import { refusedAsParty } from '@/features/files/evidence';
import type { PayoutDTO } from '@/lib/api/generated/model';

/**
 * Hakediş ödemesi görünüm modeli (WEB-012; saf, birim testli). Yalnız gösterilen alanlar (izin listesi). Dekont
 * adresi görünüme hiç girmez (kullanımdan kalkan `receipt_url` dahil; BE-127): dekont yalnız ödenmiş hakedişte vardır,
 * adres tıklanınca `downloadOrgPayoutReceipt` ile alınır (`PayoutReceiptDownload`). IBAN yalnız Go'nun maskeli değeri.
 */
export type PayoutView = Pick<
  PayoutDTO,
  | 'payout_id'
  | 'payee_id'
  | 'status'
  | 'amount'
  | 'currency'
  | 'holder_snapshot'
  | 'iban_masked'
  | 'created_at'
  | 'approved_at'
  | 'paid_at'
  | 'bank_reference'
  | 'cancelled_at'
  | 'cancel_reason'
  | 'failure_reason'
  | 'items'
  | 'receipt_file_state'
> & { hasReceipt: boolean; receiptPartyOnly: boolean };

/**
 * Okur kaydın tarafı olan kuruluşun üyesi mi (BE-248, BE-254): Go'nun açık işareti `receipt_downloadable` (BE-258),
 * yalnız temiz dekontta okunur (`refusedAsParty`). Ödenmemiş hakedişte alan yoktur.
 */
export const receiptPartyOnly = (
  dto: Pick<PayoutDTO, 'receipt_file_state' | 'receipt_downloadable'>,
): boolean => refusedAsParty(dto.receipt_file_state, dto.receipt_downloadable);

export function toPayoutView(dto: PayoutDTO): PayoutView {
  return {
    payout_id: dto.payout_id,
    payee_id: dto.payee_id,
    status: dto.status,
    amount: dto.amount,
    currency: dto.currency,
    holder_snapshot: dto.holder_snapshot,
    iban_masked: dto.iban_masked,
    created_at: dto.created_at,
    approved_at: dto.approved_at,
    paid_at: dto.paid_at,
    bank_reference: dto.bank_reference,
    cancelled_at: dto.cancelled_at,
    cancel_reason: dto.cancel_reason,
    failure_reason: dto.failure_reason,
    items: dto.items?.map((i) => ({
      line_id: i.line_id,
      order_id: i.order_id,
      order_no: i.order_no,
      amount: i.amount,
    })),
    receipt_file_state: dto.receipt_file_state,
    hasReceipt: dto.status === 'paid',
    receiptPartyOnly: receiptPartyOnly(dto),
  };
}
