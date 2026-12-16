'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { HesapDurumu } from '@/features/auth/components/hesap';
import { TokenPage } from '@/features/auth/components/token-page';
import { Link } from '@/i18n/navigation';
import { useConfirmEmailChange } from '@/lib/api/generated/endpoints/identity/identity';
import { ACCOUNT_SETTINGS_PATH, PROFILE_PATH } from '@/lib/routes';

/**
 * `/dogrula/eposta-degisikligi` (koro-design B14 `durum=degisiklik`, WEB-110; bağlantı
 * `/auth/confirm-email-change#token=…`): yeni e-posta adresinin onayı (`confirmEmailChange`; oturum gerekmez, belirteç
 * kanıttır). Belirteç URL parçasından okunur, yalnız düğmeyle gönderilir, başarıdan sonra adres çubuğundan silinir.
 * Hatalar Go'nun kodundan (`identity.invalid_token` geçersiz bağlantı ekranı, `identity.email_taken` hata özeti).
 */
export function EmailChangeConfirm() {
  const t = useTranslations('settings.emailConfirm');
  const confirm = useConfirmEmailChange();
  const button = buttonVariants({ className: 'w-full' });
  const settings = (
    <Link href={ACCOUNT_SETTINGS_PATH} className={button}>
      {t('settingsLink')}
    </Link>
  );
  return (
    <TokenPage
      id="confirm-email-change"
      confirm={(data) => confirm.mutateAsync({ data })}
      checking={t('checking')}
      ready={{ icon: 'eposta', title: t('title'), body: t('confirmIntro') }}
      submit={t('confirmSubmit')}
      done={{
        icon: 'onay',
        title: t('doneTitle'),
        action: (
          <Link href={PROFILE_PATH} className={button}>
            {t('profileLink')}
          </Link>
        ),
      }}
      invalid={{ icon: 'hata', tone: 'hata', title: t('invalidTitle'), action: settings }}
      noToken={
        <HesapDurumu icon="hata" tone="hata" title={t('invalidTitle')} action={settings}>
          {t('noToken')}
        </HesapDurumu>
      }
    />
  );
}
