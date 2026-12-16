'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useConfirmEduVerification } from '@/lib/api/generated/endpoints/identity/identity';
import { EDU_VERIFICATION_PATH, PROFILE_PATH } from '@/lib/routes';

import { HesapDurumu } from './hesap';
import { TokenPage } from './token-page';

/**
 * `/dogrula/ogrenci` (koro-design B14 `durum=ogrenci`, WEB-110; bağlantı `/auth/verify-edu#token=…`): profilden
 * başlatılan `.edu.tr` öğrenci doğrulamasının onayı (`confirmEduVerification`; oturum gerekmez). Hatalar Go'nun
 * kodundan: `identity.invalid_token` (geçersiz bağlantı ekranı), `identity.edu_email_taken`,
 * `identity.edu_domain_unknown` (formun hata özeti). Hesapta doğum tarihi yoksa (bağlantı BE-202'den önce gönderilmiş)
 * Go 409 `identity.birth_date_missing` der ve belirteci harcamaz: "Önce doğum tarihini gir." + profile bağlantı;
 * belirteç adreste kalır, tarih eklenince aynı bağlantı yeniden açılır (24 saat).
 */
export function EduVerification() {
  const t = useTranslations('auth.eduVerify');
  const confirm = useConfirmEduVerification();
  const button = buttonVariants({ className: 'w-full' });
  const profile = (
    <Link href={PROFILE_PATH} className={button}>
      {t('profileLink')}
    </Link>
  );
  return (
    <TokenPage
      id="verify-edu"
      confirm={(data) => confirm.mutateAsync({ data })}
      checking={t('checking')}
      ready={{ icon: 'dogrulama', title: t('title'), body: t('confirmIntro') }}
      submit={t('confirmSubmit')}
      done={{ icon: 'dogrulama', title: t('doneTitle'), body: t('doneBody'), action: profile }}
      invalid={{
        icon: 'hata',
        tone: 'hata',
        title: t('invalidTitle'),
        body: t('invalidBody'),
        action: (
          <Link href={EDU_VERIFICATION_PATH} className={button}>
            {t('restartLink')}
          </Link>
        ),
      }}
      special={{
        'identity.birth_date_missing': {
          icon: 'bilgi',
          title: t('birthDateTitle'),
          body: t('birthDateBody'),
          action: profile,
        },
      }}
      noToken={
        <HesapDurumu
          icon="hata"
          tone="hata"
          title={t('invalidTitle')}
          action={
            <Link href={EDU_VERIFICATION_PATH} className={button}>
              {t('restartLink')}
            </Link>
          }
        >
          {t('noToken')}
        </HesapDurumu>
      }
    />
  );
}
