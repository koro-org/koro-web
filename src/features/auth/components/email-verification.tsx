'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import {
  useConfirmEmail,
  useResendEmailVerification,
} from '@/lib/api/generated/endpoints/identity/identity';
import { withRateLimitMessage } from '@/lib/forms/problem-fields';
import { LOGIN_PATH } from '@/lib/routes';

import { takeRegistrationPath } from '../pending-registration';
import { ADDRESS_RATE_LIMITED } from '../rate-limit';
import { EmailRequestForm } from './email-request-form';
import { HesapBaglanti, HesapBaslik, HesapDurumu } from './hesap';
import { TokenPage } from './token-page';

/**
 * `/dogrula` (koro-design B14, WEB-110; e-posta bağlantısı `/auth/verify-email#token=…` buraya yönlenir). Belirteç varsa
 * onay düğmesi (`confirmEmail`, 204); yoksa ya da bağlantı geçersizse doğrulama e-postasını yeniden gönderme
 * (`resendEmailVerification`, her zaman 202; sonuç metni adresten bağımsız). `.edu.tr` ile kayıt olan öğrencinin öğrenci
 * doğrulaması da bu onayla tamamlanır (BE-097); yanıt bunu söylemez, sonuç tek ekrandır.
 */
export function EmailVerification() {
  const t = useTranslations('auth.verify');
  const confirm = useConfirmEmail();
  const [resend, setResend] = useState(false);
  const [next, setNext] = useState<string>();
  const button = buttonVariants({ className: 'w-full' });

  if (resend) return <ResendVerification focus />;
  return (
    <TokenPage
      id="verify-email"
      confirm={async (data) => {
        await confirm.mutateAsync({ data });
        setNext(takeRegistrationPath());
      }}
      checking={t('checking')}
      ready={{ icon: 'eposta', title: t('title'), body: t('confirmIntro') }}
      submit={t('confirmSubmit')}
      done={{
        icon: 'onay',
        title: t('doneTitle'),
        // Aynı adresle yeniden kayıt olunduysa parola e-postadaki bağlantıyla belirlenir (BE-268, BE-269); yanıt söylemez.
        body: t('doneBody'),
        action: (
          <Link
            href={next ? { pathname: LOGIN_PATH, query: { next } } : LOGIN_PATH}
            className={button}
          >
            {t(next ? 'returnToEvent' : 'loginLink')}
          </Link>
        ),
      }}
      invalid={{
        icon: 'hata',
        tone: 'hata',
        title: t('invalidTitle'),
        body: t('invalidBody'),
        action: (
          <button type="button" className={button} onClick={() => setResend(true)}>
            {t('requestNew')}
          </button>
        ),
      }}
      noToken={<ResendVerification />}
    />
  );
}

function ResendVerification({ focus = false }: { focus?: boolean }) {
  const t = useTranslations('auth.verify');
  const resend = useResendEmailVerification();
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <HesapDurumu
        icon="eposta"
        title={t('resendDoneTitle')}
        action={
          <Link href={LOGIN_PATH} className={buttonVariants()}>
            {t('loginLink')}
          </Link>
        }
        headingRef={focusOnMount}
        role="status"
      >
        {t('resendDoneBody')}
      </HesapDurumu>
    );
  }
  return (
    <>
      <HesapBaslik headingRef={focus ? focusOnMount : undefined}>{t('resendTitle')}</HesapBaslik>
      <EmailRequestForm
        id="resend-verification"
        send={(data) => withRateLimitMessage(ADDRESS_RATE_LIMITED, resend.mutateAsync({ data }))}
        submitLabel={t('resendSubmit')}
        onSent={() => setSent(true)}
      />
      <HesapBaglanti>
        {t('alreadyVerified')} <Link href={LOGIN_PATH}>{t('loginLink')}</Link>
      </HesapBaglanti>
    </>
  );
}
