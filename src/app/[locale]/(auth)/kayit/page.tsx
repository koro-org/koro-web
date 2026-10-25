import { getTranslations } from 'next-intl/server';

import { RegisterForm } from '@/features/auth/components/register-form';
import { titleMetadata } from '@/i18n/metadata';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { LOGIN_PATH } from '@/lib/routes';

export const generateMetadata = titleMetadata('auth.register.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('auth.register');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <RegisterForm />
      <p>
        {t('haveAccount')} <Link href={LOGIN_PATH}>{t('loginLink')}</Link>
      </p>
    </main>
  );
}
