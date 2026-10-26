'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { adminDownloadIncomingTransferReceipt } from '@/lib/api/generated/endpoints/payments/payments';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * Gelen havalenin banka dekontu (`adminDownloadIncomingTransferReceipt`, BE-129; `payments.transfer.read` pad + fin):
 * imzalı adres (≤ 5 dk) yalnız tıklanınca, önbelleksiz istenir; her indirme Go'da denetime yazılır. Dekontsuz havalede
 * düğme yok (Go 404), temiz değilse Go 409 `files.not_clean` (hata metni).
 */
export function TransferReceiptDownload({ transferId }: { transferId: string }) {
  const t = useTranslations('admin.finance.transfers');
  return (
    <ActionButton
      run={() =>
        openSignedDownload(() => adminDownloadIncomingTransferReceipt(transferId, NO_STORE))
      }
    >
      {t('receipt')}
    </ActionButton>
  );
}
