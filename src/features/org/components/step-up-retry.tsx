'use client';

import { useTranslations } from 'next-intl';

import { useRequestStepUp } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

/**
 * Sunucu okuması `authz.mfa_required` döndü (MFA isteyen rol, oturum MFA'sız, doğrulama uygulaması kurulu): kod
 * penceresi (`StepUpProvider`) açılır; doğrulanınca sayfa sunucuda yeniden okunur.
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
      className={buttonVariants()}
    >
      {t('stepUp')}
    </button>
  );
}
