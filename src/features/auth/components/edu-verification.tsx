'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ResultPanel } from '@/components/forms/result-panel';
import { Link } from '@/i18n/navigation';
import { useConfirmEduVerification } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError } from '@/lib/api/http';
import { HOME_AFTER_LOGIN, PROFILE_PATH } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';
import { TokenConfirmForm } from './token-confirm-form';

/**
 * `/dogrula/ogrenci` (bağlantı `/auth/verify-edu#token=…`): profilden başlatılan `.edu.tr` öğrenci doğrulamasının
 * onayı (`confirmEduVerification`; oturum gerekmez). Hatalar Go'nun kodundan: `identity.invalid_token`,
 * `identity.edu_email_taken`, `identity.edu_domain_unknown`. Doğrulamayı başlatma profil sayfasındadır (WEB-004).
 * Hesapta doğum tarihi yoksa (bağlantı BE-202'den önce gönderilmiş) Go 409 `identity.birth_date_missing` der ve
 * belirteci harcamaz: ileti + profile bağlantı (hesap bilgileri ya da doğum tarihi istemi); belirteç adreste kalır,
 * tarih eklenince aynı bağlantı yeniden açılır (24 saat).
 */
export function EduVerification() {
  const t = useTranslations('auth.eduVerify');
  const token = useHashToken();
  const [done, setDone] = useState(false);
  const [birthDateMissing, setBirthDateMissing] = useState(false);
  const confirm = useConfirmEduVerification();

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
  if (!token) return <p>{t('noToken')}</p>;
  return (
    <>
      <p>{t('confirmIntro')}</p>
      <TokenConfirmForm
        id="verify-edu"
        token={token}
        confirm={async (data) => {
          try {
            return await confirm.mutateAsync({ data });
          } catch (error) {
            setBirthDateMissing(
              error instanceof ApiError && error.code === 'identity.birth_date_missing',
            );
            throw error;
          }
        }}
        onConfirmed={() => {
          clearHashToken();
          setDone(true);
        }}
      >
        {t('confirmSubmit')}
      </TokenConfirmForm>
      {birthDateMissing ? (
        <p>
          <Link href={PROFILE_PATH}>{t('birthDateLink')}</Link>
        </p>
      ) : null}
    </>
  );
}
