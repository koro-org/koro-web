'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { useRouter } from '@/i18n/navigation';
import { withdrawContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import { okData } from '@/lib/api/http';

/**
 * Bekleyen talebi geri çek (`withdrawContactRequest`; WEB-013): onaylı; harcanan birim geri verilmez (Go). Başarıda
 * sayfa sunucuda yeniden okunur.
 */
export function WithdrawContactRequest({ orgId, requestId }: { orgId: string; requestId: string }) {
  const t = useTranslations('contactRequests.detail');
  const router = useRouter();
  return (
    <ActionButton
      run={async () => okData(await withdrawContactRequest(orgId, requestId))}
      confirm={t('withdrawConfirm')}
      onDone={() => router.refresh()}
    >
      {t('withdraw')}
    </ActionButton>
  );
}
