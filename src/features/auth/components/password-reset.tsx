'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import {
  useConfirmPasswordReset,
  useRequestPasswordReset,
} from '@/lib/api/generated/endpoints/identity/identity';
import { ConfirmPasswordResetBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { useApiForm } from '@/lib/forms/use-api-form';
import { LOGIN_PATH } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';
import { EmailRequestForm } from './email-request-form';

/**
 * `/sifre-sifirla` (bağlantı `/auth/reset-password#token=…`). Belirteç yoksa sıfırlama bağlantısı isteği
 * (`requestPasswordReset`, her zaman 202, bağlantı 30 dk geçerli); varsa yeni parola (`confirmPasswordReset`;
 * Go hesabın bütün oturumlarını kapatır). Güvenlik bildirimlerindeki belirteçsiz bağlantı da buraya gelir.
 */
export function PasswordReset() {
  const t = useTranslations('auth.reset');
  const token = useHashToken();
  const [view, setView] = useState<'auto' | 'request' | 'done'>('auto');
  const request = useRequestPasswordReset();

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
  if (token && view === 'auto') {
    return (
      <>
        <NewPasswordForm
          token={token}
          onDone={() => {
            clearHashToken();
            setView('done');
          }}
        />
        <p>
          {t('brokenLink')}{' '}
          <button
            type="button"
            onClick={() => {
              clearHashToken();
              setView('request');
            }}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('requestNew')}
          </button>
        </p>
      </>
    );
  }
  return (
    <section aria-labelledby="reset-request-title">
      <h2 id="reset-request-title">{t('requestTitle')}</h2>
      <p>{t('requestIntro')}</p>
      <EmailRequestForm
        id="reset-request"
        send={(data) => request.mutateAsync({ data })}
        submitLabel={t('requestSubmit')}
        doneTitle={t('requestDoneTitle')}
        doneBody={t('requestDoneBody')}
      />
    </section>
  );
}

function NewPasswordForm({ token, onDone }: { token: string; onDone: () => void }) {
  const t = useTranslations('auth');
  const form = useApiForm(ConfirmPasswordResetBody, { token, new_password: '' });
  const { mutateAsync } = useConfirmPasswordReset();
  return (
    <ApiForm
      id="reset-confirm"
      form={form}
      labels={{ new_password: t('fields.newPassword') }}
      submit={(data) => mutateAsync({ data })}
      onSuccess={onDone}
    >
      <TextField
        name="new_password"
        type="password"
        autoComplete="new-password"
        hint={t('fields.passwordHint')}
        required
      />
      <SubmitButton>{t('reset.confirmSubmit')}</SubmitButton>
    </ApiForm>
  );
}
