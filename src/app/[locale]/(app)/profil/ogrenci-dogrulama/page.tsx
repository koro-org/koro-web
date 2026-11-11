import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { EduVerificationPanel } from '@/features/profile/components/edu-verification-panel';
import { loadEduVerification } from '@/features/profile/server/load';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('profile.edu.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, verification, me] = await Promise.all([
    getTranslations('profile.edu'),
    loadEduVerification(),
    getCurrentUser(),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <EduVerificationPanel verification={verification} birthDateNeeded={!me.birth_date} />
    </main>
  );
}
