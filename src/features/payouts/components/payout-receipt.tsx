'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { getOrgPayout } from '@/lib/api/generated/endpoints/ledger/ledger';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';

/**
 * Hakediş dekontu (WEB-012). Go dekontun ≤ 5 dk imzalı adresini `getOrgPayout` yanıtında verir; sayfa bu adresi
 * taşımaz. Tıklanınca ödeme tarayıcıdan ham istekle (`NO_STORE`, sorgu önbelleği yok) yeniden okunur ve yalnız
 * adres açılır (`openSignedDownload`: http(s) denetimi, URL çubuğuna girmez).
 */
export async function fetchReceiptLink(orgId: string, payoutId: string) {
  const payout = okData(await getOrgPayout(orgId, payoutId, NO_STORE));
  return { status: 200, data: { url: payout.receipt_url } };
}

export function PayoutReceiptDownload({ orgId, payoutId }: { orgId: string; payoutId: string }) {
  const t = useTranslations('payouts');
  return (
    <ActionButton run={() => openSignedDownload(() => fetchReceiptLink(orgId, payoutId))}>
      {t('downloadReceipt')}
    </ActionButton>
  );
}
