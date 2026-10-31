import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { EDU_VERIFICATION_PATH } from '@/lib/routes';

/** Öğrenci uçları 403 `students.verification_required` döndüğünde bölümün yerine (karar Go'nun). */
export async function VerificationRequired() {
  const t = await getTranslations('profile');
  return (
    <SectionCard aria-labelledby="verification-required">
      <h2 id="verification-required">{t('verificationRequired.title')}</h2>
      <p>{t('verificationRequired.body')}</p>
      <p>
        <Link href={EDU_VERIFICATION_PATH}>{t('verificationRequired.link')}</Link>
      </p>
    </SectionCard>
  );
}
