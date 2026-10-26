'use client';

import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { useRouter } from '@/i18n/navigation';
import { cancelDispatch } from '@/lib/api/generated/endpoints/outreach/outreach';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Planlanmış dağıtımı iptal et (`cancelDispatch`; WEB-011). Yalnız `scheduled` iken (koşmaya başlayınca Go 409
 * `outreach.invalid_state`); şirketin dağıtım hakkı geri döner.
 */
export function CancelDispatch({ orgId, dispatchId }: { orgId: string; dispatchId: string }) {
  const t = useTranslations('outreach.dispatch');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  return (
    <ActionButton
      run={async () =>
        okData(
          await cancelDispatch(orgId, dispatchId, {
            headers: idempotency.headers({ cancel: dispatchId }),
          }),
        )
      }
      confirm={t('cancelConfirm')}
      onDone={() => router.refresh()}
    >
      {t('cancel')}
    </ActionButton>
  );
}
