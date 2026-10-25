import { getTranslations } from 'next-intl/server';

import { EmailVerification } from '@/features/auth/components/email-verification';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.verify.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('auth.verify');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <EmailVerification />
    </main>
  );
}
