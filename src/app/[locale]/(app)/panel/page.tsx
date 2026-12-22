import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { Dashboard } from '@/features/profile/components/dashboard';
import { loadEduVerification } from '@/features/profile/server/load';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('profile.dashboard.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, edu] = await Promise.all([
    getTranslations('profile.dashboard'),
    getCurrentUser(),
    loadEduVerification(),
  ]);
  return (
    <main id="main" data-sirali>
      <h1>{t('title')}</h1>
      <Dashboard me={me} edu={edu} />
    </main>
  );
}
