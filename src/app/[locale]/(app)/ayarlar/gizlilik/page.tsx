import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { PrivacyForm } from '@/features/privacy/components/privacy-form';
import { VerificationRequired } from '@/features/profile/components/verification-required';
import { STUDENT_ABSENT } from '@/features/profile/server/load';
import { fetchMine } from '@/features/me/server/fetch';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  type getMyPrivacyResponse,
  getGetMyPrivacyUrl,
} from '@/lib/api/generated/endpoints/students/students';

export const generateMetadata = titleMetadata('settings.sections.privacy.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, privacy] = await Promise.all([
    getTranslations('privacy.settings'),
    getCurrentUser(),
    fetchMine<getMyPrivacyResponse>(getGetMyPrivacyUrl(), { missing: STUDENT_ABSENT }),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      {privacy ? <PrivacyForm privacy={privacy} isMinor={me.is_minor} /> : <VerificationRequired />}
    </main>
  );
}
