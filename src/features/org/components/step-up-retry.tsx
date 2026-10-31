'use client';

import { useTranslations } from 'next-intl';

import { useRequestStepUp } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Sunucu okuması `authz.mfa_required` döndü (MFA isteyen rol, oturum MFA'sız): doğrulama paneli (`StepUpProvider`,
 * `(org)` layout'u) açılır; doğrulanınca sayfa sunucuda yeniden okunur.
 */
export function StepUpRetry() {
  const t = useTranslations('org.forbidden');
  const requestStepUp = useRequestStepUp();
  const router = useRouter();
  if (!requestStepUp) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        if (await requestStepUp()) router.refresh();
      }}
      className={buttonVariants({ variant: 'outline' })}
    >
      {t('stepUp')}
    </button>
  );
}
