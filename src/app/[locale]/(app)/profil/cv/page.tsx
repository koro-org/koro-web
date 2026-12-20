import { getTranslations } from 'next-intl/server';

import { CvManager } from '@/features/profile/components/cv-manager';
import { VerificationRequired } from '@/features/profile/components/verification-required';
import { loadCvs } from '@/features/profile/server/load';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('profile.cv.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, cvs] = await Promise.all([getTranslations('profile.cv'), loadCvs()]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      {cvs?.length !== 0 ? <p>{t('intro')}</p> : null}
      {cvs ? <CvManager cvs={cvs} /> : <VerificationRequired />}
    </main>
  );
}
