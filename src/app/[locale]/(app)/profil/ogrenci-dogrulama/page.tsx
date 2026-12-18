import { getTranslations } from 'next-intl/server';

import { GeriBaglanti } from '@/components/koro/geri-baglanti';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { EduVerificationPanel } from '@/features/profile/components/edu-verification-panel';
import { SAYFA_GENISLIGI } from '@/features/me/components/site-page';
import { loadEduVerification } from '@/features/profile/server/load';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { PROFILE_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

export const generateMetadata = titleMetadata('profile.edu.title');

/** Öğrenci doğrulama (koro-design B15, WEB-110): profile dönüş, başlık, durum kartı ve yöntem formu. */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, verification, me] = await Promise.all([
    getTranslations('profile.edu'),
    loadEduVerification(),
    getCurrentUser(),
  ]);
  return (
    <main id="main" className={cn(SAYFA_GENISLIGI.form, '-mt-2 sm:-mt-4')}>
      <GeriBaglanti href={PROFILE_PATH}>{t('back')}</GeriBaglanti>
      <h1 className="mt-4 mb-6 text-[32px] leading-[38px] font-bold tracking-[-0.03em] sm:text-5xl sm:leading-[52px] sm:tracking-[-0.035em]">
        {t('title')}
      </h1>
      <EduVerificationPanel verification={verification} birthDateNeeded={!me.birth_date} />
    </main>
  );
}
