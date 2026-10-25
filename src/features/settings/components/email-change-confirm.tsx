'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ResultPanel } from '@/components/forms/result-panel';
import { TokenConfirmForm } from '@/features/auth/components/token-confirm-form';
import { clearHashToken, useHashToken } from '@/features/auth/hash-token';
import { Link } from '@/i18n/navigation';
import { useConfirmEmailChange } from '@/lib/api/generated/endpoints/identity/identity';
import { ACCOUNT_SETTINGS_PATH, HOME_AFTER_LOGIN } from '@/lib/routes';

/**
 * `/dogrula/eposta-degisikligi` (bağlantı `/auth/confirm-email-change#token=…`): yeni e-posta adresinin onayı
 * (`confirmEmailChange`; oturum gerekmez, belirteç kanıttır). Belirteç URL parçasından okunur, yalnız düğmeyle
 * gönderilir, başarıdan sonra adres çubuğundan silinir. Hatalar Go'nun kodundan (`identity.invalid_token`,
 * `identity.email_taken`).
 */
export function EmailChangeConfirm() {
  const t = useTranslations('settings.emailConfirm');
  const token = useHashToken();
  const [done, setDone] = useState(false);
  const confirm = useConfirmEmailChange();

  if (token === undefined) return null;
  if (done) {
    return (
      <ResultPanel title={t('doneTitle')}>
        <p>{t('doneBody')}</p>
        <p>
          <Link href={HOME_AFTER_LOGIN}>{t('panelLink')}</Link>
        </p>
      </ResultPanel>
    );
  }
  if (!token) {
    return (
      <p>
        {t('noToken')} <Link href={ACCOUNT_SETTINGS_PATH}>{t('settingsLink')}</Link>
      </p>
    );
  }
  return (
    <>
      <p>{t('confirmIntro')}</p>
      <TokenConfirmForm
        id="confirm-email-change"
        token={token}
        confirm={(data) => confirm.mutateAsync({ data })}
        onConfirmed={() => {
          clearHashToken();
          setDone(true);
        }}
      >
        {t('confirmSubmit')}
      </TokenConfirmForm>
    </>
  );
}
