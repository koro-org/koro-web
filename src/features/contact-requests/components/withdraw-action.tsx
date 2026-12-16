'use client';

import { useTranslations } from 'next-intl';

import { OnayPenceresi } from '@/components/koro/panel/onay';
import { useRouter } from '@/i18n/navigation';
import { withdrawContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import { okData } from '@/lib/api/http';

/**
 * Bekleyen talebi geri çek (`withdrawContactRequest`; WEB-013 → WEB-114 koro-design `iletisim-talepleri.html` onay
 * penceresi): "Talebi geri çekmek istiyor musun?"; harcanan birim geri verilmez (Go). Başarıda sayfa sunucuda yeniden
 * okunur.
 */
export function WithdrawContactRequest({ orgId, requestId }: { orgId: string; requestId: string }) {
  const t = useTranslations('contactRequests.detail');
  const router = useRouter();
  return (
    <OnayPenceresi
      trigger={t('withdrawShort')}
      title={t('withdrawTitle')}
      body={t('withdrawConfirm')}
      confirm={t('withdraw')}
      cancel={t('cancel')}
      run={async () => okData(await withdrawContactRequest(orgId, requestId))}
      onDone={() => router.refresh()}
    />
  );
}
