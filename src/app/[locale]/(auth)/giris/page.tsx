import { getTranslations } from 'next-intl/server';

import { LoginForm } from '@/features/auth/components/login-form';
import { titleMetadata } from '@/i18n/metadata';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { PASSWORD_RESET_PATH, REGISTER_PATH, safeNextPath, VERIFY_EMAIL_PATH } from '@/lib/routes';

export const generateMetadata = titleMetadata('auth.login.title');

type Props = LocaleParams & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ params, searchParams }: Props) {
  await initLocale(params);
  const { next } = await searchParams;
  const t = await getTranslations('auth.login');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      {/* `?next=` yalnız aynı origin göreli yol olabilir (açık yönlendirme yok); form da yeniden denetler. */}
      <LoginForm next={safeNextPath(typeof next === 'string' ? next : undefined)} />
      <nav aria-label={t('moreLabel')}>
        <ul className="mt-6 flex list-none flex-col gap-2 border-t p-0 pt-4 text-sm">
          <li>
            <Link href={PASSWORD_RESET_PATH}>{t('forgotPassword')}</Link>
          </li>
          <li>
            <Link href={VERIFY_EMAIL_PATH}>{t('verifyEmail')}</Link>
          </li>
          <li>
            <Link href={REGISTER_PATH}>{t('register')}</Link>
          </li>
        </ul>
      </nav>
    </main>
  );
}
