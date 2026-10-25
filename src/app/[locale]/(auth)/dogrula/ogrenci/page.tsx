import { getTranslations } from 'next-intl/server';

import { EduVerification } from '@/features/auth/components/edu-verification';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.eduVerify.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('auth.eduVerify');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <EduVerification />
    </main>
  );
}
