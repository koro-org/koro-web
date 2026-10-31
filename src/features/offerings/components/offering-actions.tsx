'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { cancelOffering, submitOffering } from '@/lib/api/generated/endpoints/catalog/catalog';
import type { OfferingDTOStatus } from '@/lib/api/generated/model';
import { CancelOfferingBody } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';

/**
 * Teklifin durum eylemleri (WEB-012; 03 §5.14): taslağı onaya gönder (`submitOffering`: hizmet satılabilir, alacaklı
 * etkin ve onaylı banka hesabı olmalı; eksik ne ise Go söyler) ve iptal (`cancelOffering`, gerekçeli; ödenmemiş
 * siparişler iptal, ödenmişler iade kuyruğuna Go'da). Düğmeler ipucudur; karar Go'nun. Başarıda sayfa yeniden okunur.
 */
const cancelReason = filled(CancelOfferingBody.shape.cancel_reason);

export function OfferingActions({
  offeringId,
  title,
  status,
}: {
  offeringId: string;
  title: string;
  status: OfferingDTOStatus;
}) {
  const t = useTranslations('offerings.actions');
  const router = useRouter();
  const refresh = () => router.refresh();
  if (status === 'cancelled') return null;
  return (
    <SectionCard aria-labelledby="offering-actions-title">
      <h2 id="offering-actions-title">{t('title')}</h2>
      {status === 'draft' ? (
        <>
          <p>{t('submitHint')}</p>
          <ActionButton
            run={async () => okData(await submitOffering(offeringId))}
            confirm={t('submitConfirm', { title })}
            onDone={refresh}
          >
            {t('submit')}
          </ActionButton>
        </>
      ) : null}
      <ReasonAction
        id="offering-cancel"
        label={t('cancel')}
        field="cancel_reason"
        reasonLabel={t('cancelReason')}
        hint={t('cancelHint')}
        schema={cancelReason}
        run={async (reason) => okData(await cancelOffering(offeringId, { cancel_reason: reason }))}
        onDone={refresh}
      />
    </SectionCard>
  );
}
