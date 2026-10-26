'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { useRouter } from '@/i18n/navigation';
import {
  downloadRefundRequestEvidence,
  withdrawRefundRequest,
} from '@/lib/api/generated/endpoints/payments/payments';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * İade talebinin satır eylemleri (WEB-024; BE-132):
 *
 * - `RefundEvidenceDownload`: alıcının kanıt dosyası (Q-29: alıcı ve satıcı tarafı, finans). ≤ 5 dk imzalı adres
 *   **yalnız tıklanınca** alınır, önbelleğe girmez (`openSignedDownload` + `NO_STORE`); her indirme Go'da denetlenir,
 *   virüs taraması bitmediyse 409 `files.not_clean`.
 * - `WithdrawRefundRequest`: alıcı şirketin yöneticisi, karar verilmeden önce (Go 409 `payments.invalid_state`). Gövde
 *   yok; onay adımından sonra çalışır, sayfa sunucuda yeniden okunur.
 */
export function RefundEvidenceDownload({ refundRequestId }: { refundRequestId: string }) {
  const t = useTranslations('refundRequests');
  return (
    <ActionButton
      run={() => openSignedDownload(() => downloadRefundRequestEvidence(refundRequestId, NO_STORE))}
    >
      {t('evidence')}
    </ActionButton>
  );
}

export function WithdrawRefundRequest({ refundRequestId }: { refundRequestId: string }) {
  const t = useTranslations('refundRequests.buyer');
  const router = useRouter();
  return (
    <ActionButton
      run={async () => okData(await withdrawRefundRequest(refundRequestId))}
      confirm={t('withdrawQuestion')}
      onDone={() => router.refresh()}
    >
      {t('withdraw')}
    </ActionButton>
  );
}
