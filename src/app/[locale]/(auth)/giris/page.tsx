import { getTranslations } from 'next-intl/server';

import { EtkinlikOzeti, HesapBaglanti } from '@/features/auth/components/hesap';
import { LoginForm } from '@/features/auth/components/login-form';
import { nextEventSummary } from '@/features/auth/server/next-event';
import { titleMetadata } from '@/i18n/metadata';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { HOME_AFTER_LOGIN, PASSWORD_RESET_PATH, REGISTER_PATH, safeNextPath } from '@/lib/routes';

export const generateMetadata = titleMetadata('auth.login.title');

type Props = LocaleParams & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Giriş (koro-design B12, WEB-110): başlık, form, "Parolanı mı unuttun?" ve "Hesabın yok mu? Kayıt ol". `?next=` yalnız
 * aynı origin göreli yol olabilir (`safeNextPath`; açık yönlendirme yok, form da yeniden denetler). Etkinlikten
 * gelindiyse (`next` public etkinlik sayfası) kartın başında etkinlik özeti, kayıt bağlantısı da dönüş yolunu taşır.
 */
export default async function Page({ params, searchParams }: Props) {
  await initLocale(params);
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === 'string' ? next : undefined);
  const carried = target === HOME_AFTER_LOGIN ? undefined : target;
  const [t, event] = await Promise.all([
    getTranslations('auth.login'),
    nextEventSummary(carried, 'login'),
  ]);
  return (
    <LoginForm
      next={event?.registration?.path ?? target}
      title={t('title')}
      intro={
        event ? (
          <EtkinlikOzeti
            startsAt={event.startsAt}
            timeZone={event.timeZone}
            title={t('forEvent', { event: event.title })}
            detail={event.detail}
          />
        ) : null
      }
      footer={
        <>
          <HesapBaglanti>
            <Link href={PASSWORD_RESET_PATH}>{t('forgotPassword')}</Link>
          </HesapBaglanti>
          <HesapBaglanti>
            {t('noAccount')}{' '}
            <Link
              href={carried ? { pathname: REGISTER_PATH, query: { next: carried } } : REGISTER_PATH}
            >
              {t('register')}
            </Link>
          </HesapBaglanti>
        </>
      }
    />
  );
}
