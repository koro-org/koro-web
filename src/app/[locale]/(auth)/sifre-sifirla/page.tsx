import { getTranslations } from 'next-intl/server';

import { PasswordReset } from '@/features/auth/components/password-reset';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.reset.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('auth.reset');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <PasswordReset />
    </main>
  );
}
