'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { downloadOrgPayoutReceipt } from '@/lib/api/generated/endpoints/ledger/ledger';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * Hakediş dekontu (WEB-012, BE-127). Dekontun ≤ 5 dk imzalı adresi ayrı uçtan (`downloadOrgPayoutReceipt`; Go her
 * indirmeyi denetler) yalnız tıklanınca, ham istekle ve önbelleksiz (`NO_STORE`) alınır; sayfa adresi hiç taşımaz.
 * Ödenmemiş hakediş 409 `ledger.invalid_state`, taranmamış dosya 409 `files.not_clean` (düğmenin hata metni).
 */
export function PayoutReceiptDownload({ orgId, payoutId }: { orgId: string; payoutId: string }) {
  const t = useTranslations('payouts');
  return (
    <ActionButton
      run={() => openSignedDownload(() => downloadOrgPayoutReceipt(orgId, payoutId, NO_STORE))}
    >
      {t('downloadReceipt')}
    </ActionButton>
  );
}
