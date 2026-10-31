'use client';

import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import { adminReplacePayoutReceipt } from '@/lib/api/generated/endpoints/ledger/ledger';
import type { ReplaceReceiptInputBody } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';

/**
 * Ödenmiş hakedişin reddedilmiş dekontunu yeniden yükle (BE-154; `adminReplacePayoutReceipt`, `mark_paid` ile aynı
 * hücre: fin). Yeni `payout_receipt` yüklemesi (yöneticinin kendi dosyası) → uç → `PayoutAdminDTO`. Hakediş, defter,
 * banka referansı ve dört göz sütunları değişmez; Go 409 `files.not_rejected` (dekont artık reddedilmiş değil),
 * `ledger.invalid_state` (ödenmemiş). Sayfa yalnız `receipt_file_state = rejected` ve rol ipucunda çizer.
 */
export function ReplacePayoutReceipt({ payoutId }: { payoutId: string }) {
  return (
    <ReplaceEvidence
      id={`payout-${payoutId}-replace-receipt`}
      target={{ purpose: 'payout_receipt' }}
      send={async (fileId, keyFor) => {
        const body: ReplaceReceiptInputBody = { receipt_file_id: fileId };
        return okData(await adminReplacePayoutReceipt(payoutId, body, { headers: keyFor(body) }));
      }}
    />
  );
}
