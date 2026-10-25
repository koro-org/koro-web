'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ResultPanel } from '@/components/forms/result-panel';
import { Link } from '@/i18n/navigation';
import { useConfirmEduVerification } from '@/lib/api/generated/endpoints/identity/identity';
import { HOME_AFTER_LOGIN } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';
import { TokenConfirmForm } from './token-confirm-form';

/**
 * `/dogrula/ogrenci` (bağlantı `/auth/verify-edu#token=…`): profilden başlatılan `.edu.tr` öğrenci doğrulamasının
 * onayı (`confirmEduVerification`; oturum gerekmez). Hatalar Go'nun kodundan: `identity.invalid_token`,
 * `identity.edu_email_taken`, `identity.edu_domain_unknown`. Doğrulamayı başlatma profil sayfasındadır (WEB-004).
 */
export function EduVerification() {
  const t = useTranslations('auth.eduVerify');
  const token = useHashToken();
  const [done, setDone] = useState(false);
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
