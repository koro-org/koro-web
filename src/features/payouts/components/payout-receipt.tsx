'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { downloadOrgPayoutReceipt } from '@/lib/api/generated/endpoints/ledger/ledger';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * Hakediş dekontu (WEB-012, BE-127). Dekontun ≤ 5 dk imzalı adresi ayrı uçtan (`downloadOrgPayoutReceipt`; Go her
 * indirmeyi denetler) yalnız tıklanınca, ham istekle ve önbelleksiz (`NO_STORE`) alınır; sayfa adresi hiç taşımaz.
 * Ödenmemiş hakediş 409 `ledger.invalid_state`, taranmamış dosya 409 `files.not_clean` (düğmenin hata metni);
 * kaydın tarafı olan personele 403 → taraf notu (BE-254, `partyErrors`).
 */
export function PayoutReceiptDownload({ orgId, payoutId }: { orgId: string; payoutId: string }) {
  const t = useTranslations('payouts');
  return (
    <ProblemAudienceProvider audience="party">
      <ActionButton
        run={() => openSignedDownload(() => downloadOrgPayoutReceipt(orgId, payoutId, NO_STORE))}
      >
        {t('downloadReceipt')}
      </ActionButton>
    </ProblemAudienceProvider>
  );
}
