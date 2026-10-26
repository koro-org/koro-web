import type { PayoutDTO } from '@/lib/api/generated/model';

/**
 * Hakediş ödemesi görünüm modeli (WEB-012; saf, birim testli). Yalnız gösterilen alanlar (izin listesi). Dekontun
 * imzalı adresi (`receipt_url`, 5 dk) görünüm modeline **girmez**: sayfa HTML'ine, RSC yüküne ve önbelleğe yazılmasın
 * diye yalnız "dekont var" bilgisi taşınır; adres tıklanınca tarayıcıdan ham istekle yeniden alınır
 * (`PayoutReceiptDownload`). IBAN yalnız Go'nun maskeli değeri.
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
> & { hasReceipt: boolean };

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
    hasReceipt: Boolean(dto.receipt_url),
  };
}
