'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { ResultPanel } from '@/components/forms/result-panel';
import { buttonVariants } from '@/components/ui/button';
import { OneTimeCodeField, ResendControl } from '@/features/sms/components/sms-parts';
import { type SmsResend, useSmsResend } from '@/features/sms/resend';
import { Link } from '@/i18n/navigation';
import {
  confirmPasswordResetSms,
  requestPasswordReset,
  useConfirmPasswordReset,
} from '@/lib/api/generated/endpoints/identity/identity';
import {
  ConfirmPasswordResetBody,
  ConfirmPasswordResetSmsBody,
  RequestPasswordResetBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { LOGIN_PATH } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';

/**
 * `/sifre-sifirla` (bağlantı `/auth/reset-password#token=…`). Belirteç yoksa sıfırlama isteği (`requestPasswordReset`,
 * her zaman 202): e-postayla bağlantı (30 dk, varsayılan) ya da "Kodu SMS ile gönder" (`channel: sms`, BE-172). Go SMS'i
 * yalnız sahibi ayarlardan açmış uygun hesaba (BE-186: tercih en az 7 gün önce açılmış, doğrulanmış numara, SMS ikinci
 * adımı kapalı, org ve platform rolü yok) gönderir, gerisine aynı yanıtla e-posta bağlantısı; ekran da tek tip metinle
 * hem kod formunu hem e-posta yolunu söyler (hesap, numara, tercih var mı sızmaz; yanıta göre dal yok). Kod
 * formu `confirmPasswordResetSms` (`email, code, new_password`; adres yalnız bellekte, formda yeniden sorulmaz).
 * Belirteç varsa yeni parola (`confirmPasswordReset`). İki yolda da Go hesabın bütün oturumlarını kapatır.
 */
export function PasswordReset() {
  const t = useTranslations('auth.reset');
  const token = useHashToken();
  const [view, setView] = useState<'auto' | 'request' | 'done'>('auto');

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
  return <ResetRequest onDone={() => setView('done')} />;
}

const requestSchema = z.object({
  email: filled(RequestPasswordResetBody.shape.email),
  channel: RequestPasswordResetBody.shape.channel,
});

type Requested = { channel: 'email' } | { channel: 'sms'; email: string };

function ResetRequest({ onDone }: { onDone: () => void }) {
  const t = useTranslations('auth');
  const [requested, setRequested] = useState<Requested>();
  const form = useApiForm(requestSchema, { email: '', channel: 'email' });
  const channel = useWatch({ control: form.control, name: 'channel' });
  // Yeniden gönderim (kod ekranında) aynı adresle ve ilk gönderimin geri sayımıyla.
  const smsEmail = requested?.channel === 'sms' ? requested.email : '';
  const resend = useSmsResend({
    send: async () => okData(await requestPasswordReset({ email: smsEmail, channel: 'sms' })),
  });

  if (requested?.channel === 'email') {
    return (
      <ResultPanel title={t('reset.requestDoneTitle')}>
        <p>{t('reset.requestDoneBody')}</p>
      </ResultPanel>
    );
  }
  if (requested?.channel === 'sms') {
    return (
      <SmsResetConfirm
        email={requested.email}
        resend={resend}
        onDone={onDone}
        onRestart={() => setRequested(undefined)}
      />
    );
  }
  return (
    <section aria-labelledby="reset-request-title">
      <h2 id="reset-request-title">{t('reset.requestTitle')}</h2>
      <p>{t('reset.requestIntro')}</p>
      <ApiForm
        id="reset-request"
        form={form}
        labels={{ email: t('fields.email'), channel: t('reset.channel') }}
        submit={async (data) => okData(await requestPasswordReset(data))}
        onSuccess={(_, values) => {
          if (values.channel === 'sms') {
            resend.markSent();
            setRequested({ channel: 'sms', email: values.email });
          } else {
            setRequested({ channel: 'email' });
          }
        }}
      >
        <TextField name="email" type="email" autoComplete="email" spellCheck={false} required />
        <RadioGroup
          name="channel"
          options={[
            { value: 'email', label: t('reset.channelEmail') },
            {
              value: 'sms',
              label: t('reset.channelSms'),
              description: t('reset.channelSmsHint'),
            },
          ]}
        />
        <SubmitButton>
          {channel === 'sms' ? t('reset.requestSmsSubmit') : t('reset.requestSubmit')}
        </SubmitButton>
      </ApiForm>
    </section>
  );
}

const smsConfirmSchema = z.object({
  code: filled(ConfirmPasswordResetSmsBody.shape.code),
  new_password: ConfirmPasswordResetSmsBody.shape.new_password,
});

function SmsResetConfirm({
  email,
  resend,
  onDone,
  onRestart,
}: {
  email: string;
  resend: SmsResend<unknown>;
  onDone: () => void;
  onRestart: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(smsConfirmSchema, { code: '', new_password: '' });
  return (
    <section aria-labelledby="reset-sms-title">
      <h2 id="reset-sms-title" tabIndex={-1} ref={focusOnMount}>
        {t('reset.smsTitle')}
      </h2>
      <p role="status">{t('reset.smsSentBody')}</p>
      <p>{t('reset.smsIntro')}</p>
      <ApiForm
        id="reset-sms"
        form={form}
        labels={{ code: t('fields.smsCode'), new_password: t('fields.newPassword') }}
        submit={async (data) => okData(await confirmPasswordResetSms({ email, ...data }))}
        onSuccess={onDone}
      >
        <OneTimeCodeField />
        <TextField
          name="new_password"
          type="password"
          autoComplete="new-password"
          hint={t('fields.passwordHint')}
          required
        />
        <SubmitButton>{t('reset.confirmSubmit')}</SubmitButton>
      </ApiForm>
      <ResendControl state={resend} onResend={() => void resend.run()}>
        {t('reset.smsResend')}
      </ResendControl>
      <p>
        <button
          type="button"
          onClick={onRestart}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('reset.smsRestart')}
        </button>
      </p>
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
