'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import {
  useConfirmEmail,
  useResendEmailVerification,
} from '@/lib/api/generated/endpoints/identity/identity';
import { LOGIN_PATH } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';
import { EmailRequestForm } from './email-request-form';
import { TokenConfirmForm } from './token-confirm-form';

/**
 * `/dogrula` (e-posta bağlantısı `/auth/verify-email#token=…` buraya yönlenir). Belirteç varsa onay düğmesi
 * (`confirmEmail`); yoksa ya da kullanıcı isterse doğrulama e-postasını yeniden gönderme (`resendEmailVerification`,
 * her zaman 202). `.edu.tr` ile kayıt olan öğrencinin öğrenci doğrulaması da bu onayla tamamlanır (BE-097).
 */
export function EmailVerification() {
  const t = useTranslations('auth.verify');
  const token = useHashToken();
  const [view, setView] = useState<'confirm' | 'resend' | 'done'>('confirm');
  const confirm = useConfirmEmail();
  const resend = useResendEmailVerification();

  if (token === undefined) return null;
  if (view === 'done') {
    return (
      <ResultPanel title={t('doneTitle')}>
        <p>{t('doneBody')}</p>
        <p>
          <Link href={LOGIN_PATH}>{t('loginLink')}</Link>
        </p>
      </ResultPanel>
    );
  }
  if (token && view === 'confirm') {
    return (
      <>
        <p>{t('confirmIntro')}</p>
        <TokenConfirmForm
          id="verify-email"
          token={token}
          confirm={(data) => confirm.mutateAsync({ data })}
          onConfirmed={() => {
            clearHashToken();
            setView('done');
          }}
        >
          {t('confirmSubmit')}
        </TokenConfirmForm>
        <p>
          {t('brokenLink')}{' '}
          <button
            type="button"
            onClick={() => setView('resend')}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('requestNew')}
          </button>
        </p>
      </>
    );
  }
  return (
    <section aria-labelledby="resend-title">
      <h2 id="resend-title">{t('resendTitle')}</h2>
      <p>{t('resendIntro')}</p>
      <EmailRequestForm
        id="resend-verification"
        send={(data) => resend.mutateAsync({ data })}
        submitLabel={t('resendSubmit')}
        doneTitle={t('resendDoneTitle')}
        doneBody={t('resendDoneBody')}
      />
    </section>
  );
}
