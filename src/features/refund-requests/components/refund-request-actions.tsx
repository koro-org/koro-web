'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import { useRouter } from '@/i18n/navigation';
import {
  downloadRefundRequestEvidence,
  replaceRefundRequestEvidence,
  withdrawRefundRequest,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { ReplaceRequestEvidenceInputBody } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * İade talebinin satır eylemleri (WEB-024; BE-132):
 *
 * - `RefundEvidenceDownload`: alıcının kanıt dosyası (Q-29: alıcı ve satıcı tarafı, finans). ≤ 5 dk imzalı adres
 *   **yalnız tıklanınca** alınır, önbelleğe girmez (`openSignedDownload` + `NO_STORE`); her indirme Go'da denetlenir,
 *   virüs taraması bitmediyse 409 `files.not_clean`, kaydın tarafı olan personele 403 → taraf notu (BE-254).
 * - `WithdrawRefundRequest`: alıcı şirketin yöneticisi, karar verilmeden önce (Go 409 `payments.invalid_state`). Gövde
 *   yok; onay penceresinden sonra çalışır (WEB-114), sayfa sunucuda yeniden okunur.
 * - `ReplaceRefundRequestEvidence` (BE-154b): reddedilmiş kanıtı alıcı şirketin yöneticisi, talep karara bağlanmadan
 *   yeniden yükler (`replaceRefundRequestEvidence`; yeni `refund_request_evidence` şirket adına; aksi 409
 *   `payments.invalid_state`, `files.not_rejected`).
 */
export function RefundEvidenceDownload({ refundRequestId }: { refundRequestId: string }) {
  const t = useTranslations('refundRequests');
  return (
    <ProblemAudienceProvider audience="party">
      <ActionButton
        run={() =>
          openSignedDownload(() => downloadRefundRequestEvidence(refundRequestId, NO_STORE))
        }
      >
        {t('evidence')}
      </ActionButton>
    </ProblemAudienceProvider>
  );
}

export function WithdrawRefundRequest({ refundRequestId }: { refundRequestId: string }) {
  const t = useTranslations('refundRequests.buyer');
  const router = useRouter();
  return (
    <OnayPenceresi
      trigger={t('withdraw')}
      title={t('withdrawTitle')}
      body={t('withdrawQuestion')}
      confirm={t('withdraw')}
      cancel={t('cancel')}
      run={async () => okData(await withdrawRefundRequest(refundRequestId))}
      onDone={() => router.refresh()}
    />
  );
}

export function ReplaceRefundRequestEvidence({
  refundRequestId,
  orgId,
}: {
  refundRequestId: string;
  orgId: string;
}) {
  return (
    <ReplaceEvidence
      id={`refund-request-${refundRequestId}-replace-evidence`}
      target={{ purpose: 'refund_request_evidence', orgId }}
      send={async (fileId, keyFor) => {
        const body: ReplaceRequestEvidenceInputBody = { evidence_file_id: fileId };
        return okData(
          await replaceRefundRequestEvidence(refundRequestId, body, { headers: keyFor(body) }),
        );
      }}
    />
  );
}
