'use client';

import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import type { ReauthKind } from '@/features/security/reauth';
import {
  adminReplaceIncomingTransferReceipt,
  adminReplaceIncomingTransferReturnReceipt,
  adminReplacePaymentEvidence,
  adminReplaceRefundReceipt,
} from '@/lib/api/generated/endpoints/payments/payments';
import type {
  ReplacePaymentEvidenceInputBody,
  ReplaceReceiptBody,
  ReplaceReturnReceiptInputBody,
} from '@/lib/api/generated/model';
import { AdminReplaceIncomingTransferReturnReceiptBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';

/**
 * Finansın reddedilmiş ödeme kanıtlarını yenilemesi (BE-154b, T-397; ortak `ReplaceEvidence`, yeni action yok: ilk
 * yüklemenin hücresi). Yeni dosya yöneticinin kendi yüklemesidir (amaçların `org_id`'si yok). Sayfa yalnız durum
 * `rejected` ve rol ipucunda çizer; asıl karar Go'nun (409 `files.not_rejected`, `payments.invalid_state`).
 * - Havale dekontu (`adminReplaceIncomingTransferReceipt`, `payments.transfer.create`): tahsilat aynı dosyayı izler.
 * - Havale iadesinin dekontu (`adminReplaceIncomingTransferReturnReceipt`, `mark_returned`, R; yalnız `returned`).
 * - Doğrudan ödemenin kanıtı (`adminReplacePaymentEvidence`, `payments.transfer.match`; `transfer_receipt`).
 * - Tamamlanmış iadenin dekontu (`adminReplaceRefundReceipt`, `payments.refund.complete`).
 */
export function ReplaceTransferReceipt({ transferId }: { transferId: string }) {
  return (
    <ReplaceEvidence
      id={`transfer-${transferId}-replace-receipt`}
      target={{ purpose: 'transfer_receipt' }}
      send={async (fileId, keyFor) => {
        const body: ReplaceReceiptBody = { receipt_file_id: fileId };
        return okData(
          await adminReplaceIncomingTransferReceipt(transferId, body, { headers: keyFor(body) }),
        );
      }}
    />
  );
}

const RETURN = AdminReplaceIncomingTransferReturnReceiptBody.shape;

export function ReplaceTransferReturnReceipt({
  transferId,
  reauth,
}: {
  transferId: string;
  reauth: ReauthKind;
}) {
  return (
    <ReplaceEvidence
      id={`transfer-${transferId}-replace-return-receipt`}
      target={{ purpose: 'refund_receipt' }}
      reauth={{ kind: reauth, contract: RETURN.reauth }}
      send={async (fileId, keyFor, proof) => {
        const body: ReplaceReturnReceiptInputBody = { receipt_file_id: fileId, reauth: proof };
        return okData(
          await adminReplaceIncomingTransferReturnReceipt(transferId, body, {
            headers: keyFor(body),
          }),
        );
      }}
    />
  );
}

export function ReplacePaymentEvidence({ paymentId }: { paymentId: string }) {
  return (
    <ReplaceEvidence
      id={`payment-${paymentId}-replace-evidence`}
      target={{ purpose: 'transfer_receipt' }}
      send={async (fileId, keyFor) => {
        const body: ReplacePaymentEvidenceInputBody = { evidence_file_id: fileId };
        return okData(
          await adminReplacePaymentEvidence(paymentId, body, { headers: keyFor(body) }),
        );
      }}
    />
  );
}

export function ReplaceRefundReceipt({ refundId }: { refundId: string }) {
  return (
    <ReplaceEvidence
      id={`refund-${refundId}-replace-receipt`}
      target={{ purpose: 'refund_receipt' }}
      send={async (fileId, keyFor) => {
        const body: ReplaceReceiptBody = { receipt_file_id: fileId };
        return okData(await adminReplaceRefundReceipt(refundId, body, { headers: keyFor(body) }));
      }}
    />
  );
}
