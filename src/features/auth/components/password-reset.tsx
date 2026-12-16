'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { OneTimeCodeField, ResendControl } from '@/features/sms/components/sms-parts';
import { type SmsResend, useSmsResend } from '@/features/sms/resend';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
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
import { ApiError, okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { LOGIN_PATH } from '@/lib/routes';

import { clearHashToken, useHashToken } from '../hash-token';
import { HesapBaglanti, HesapBaslik, HesapDurumu, HesapMetin, metinDugmeClassName } from './hesap';

/**
 * `/sifre-sifirla` (koro-design B16, WEB-110; bağlantı `/auth/reset-password#token=…`). Belirteç yoksa sıfırlama isteği
 * (`requestPasswordReset`, her zaman 202): e-postayla bağlantı (30 dk, varsayılan) ya da "Kodu SMS ile gönder"
 * (`channel: sms`, BE-172). Go SMS'i yalnız sahibi ayarlardan açmış uygun hesaba (BE-186) gönderir, gerisine aynı
 * yanıtla e-posta bağlantısı; ekran tek tip metinle hem kod formunu hem e-posta yolunu söyler (hesap, numara, tercih
 * var mı sızmaz; yanıta göre dal yok). Kod formu `confirmPasswordResetSms` (`email, code, new_password`; adres yalnız
 * bellekte, formda yeniden sorulmaz). Belirteç varsa yeni parola (`confirmPasswordReset`); Go belirteci reddederse
 * (`identity.invalid_token`) "Bu bağlantı geçersiz ya da kullanılmış." ekranı. Yeni parola iki kez yazılır (yalnız
 * istemcide karşılaştırılır); kural Go'nun (BE-237: sabit sayı yok, ipucu yalnız hatada). İki yolda da Go hesabın bütün
 * oturumlarını kapatır. 429 `Retry-After` ortak form/eylem kalıbından.
 */
type View = 'auto' | 'request' | 'invalid' | 'done';

export function PasswordReset() {
  const t = useTranslations('auth.reset');
  const token = useHashToken();
  const [view, setView] = useState<View>('auto');
  const button = buttonVariants({ className: 'w-full' });
  const request = () => {
    clearHashToken();
    setView('request');
  };

  if (token === undefined) return <HesapBaslik>{t('title')}</HesapBaslik>;
  if (view === 'done') {
    return (
      <HesapDurumu
        icon="onay"
        title={t('doneTitle')}
        headingRef={focusOnMount}
        role="status"
        action={
          <Link href={LOGIN_PATH} className={button}>
            {t('loginLink')}
          </Link>
        }
      >
        {t('doneBody')}
      </HesapDurumu>
    );
  }
  if (view === 'invalid') {
    return (
      <HesapDurumu
        icon="hata"
        tone="hata"
        title={t('invalidTitle')}
        headingRef={focusOnMount}
        action={
          <button type="button" className={button} onClick={request}>
            {t('requestNew')}
          </button>
        }
      >
        {t('invalidBody')}
      </HesapDurumu>
    );
  }
  if (token && view === 'auto') {
    return (
      <>
        <HesapBaslik>{t('newTitle')}</HesapBaslik>
        <NewPasswordForm
          token={token}
          onDone={() => {
            clearHashToken();
            setView('done');
          }}
          onInvalid={() => setView('invalid')}
        />
        <HesapBaglanti>
          <button type="button" onClick={request} className={metinDugmeClassName}>
            {t('requestNew')}
          </button>
        </HesapBaglanti>
      </>
    );
  }
  return <ResetRequest focus={view === 'request'} onDone={() => setView('done')} />;
}

const requestSchema = z.object({
  email: filled(RequestPasswordResetBody.shape.email),
  channel: RequestPasswordResetBody.shape.channel,
});

type Requested = { channel: 'email' | 'sms'; email: string };

function ResetRequest({ focus, onDone }: { focus: boolean; onDone: () => void }) {
  const t = useTranslations('auth');
  const [requested, setRequested] = useState<Requested>();
  const form = useApiForm(requestSchema, { email: '', channel: 'email' });
  // Yeniden gönderim (kod ekranında) aynı adresle ve ilk gönderimin geri sayımıyla.
  const smsEmail = requested?.channel === 'sms' ? requested.email : '';
  const resend = useSmsResend({
    send: async () => okData(await requestPasswordReset({ email: smsEmail, channel: 'sms' })),
  });

  if (requested?.channel === 'email') {
    return <EmailSent email={requested.email} />;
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
    <>
      <HesapBaslik headingRef={focus ? focusOnMount : undefined}>{t('reset.title')}</HesapBaslik>
      <ApiForm
        id="reset-request"
        form={form}
        labels={{ email: t('fields.email'), channel: t('reset.channel') }}
        submit={async (data) => okData(await requestPasswordReset(data))}
        onSuccess={(_, values) => {
          if (values.channel === 'sms') resend.markSent();
          setRequested({ channel: values.channel ?? 'email', email: values.email });
        }}
      >
        <TextField name="email" type="email" autoComplete="email" spellCheck={false} required />
        <RadioGroup
          name="channel"
          options={[
            { value: 'email', label: t('reset.channelEmail') },
            { value: 'sms', label: t('reset.channelSms') },
          ]}
        />
        <SubmitButton>{t('reset.requestSubmit')}</SubmitButton>
      </ApiForm>
      <HesapBaglanti>
        <Link href={LOGIN_PATH}>{t('reset.backToLogin')}</Link>
      </HesapBaglanti>
    </>
  );
}

/** "E-postanı kontrol et." (sonuç her durumda aynı) + aynı adrese yeniden gönder + "Giriş yap". */
function EmailSent({ email }: { email: string }) {
  const t = useTranslations('auth.reset');
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const again = async () => {
    const result = await action.run(() => requestPasswordReset({ email, channel: 'email' }));
    if (result.ok) toast.info(t('requestDoneBody'));
  };
  return (
    <>
      <HesapBaslik headingRef={focusOnMount}>{t('requestDoneTitle')}</HesapBaslik>
      <HesapMetin role="status">{t('requestDoneBody')}</HesapMetin>
      <button
        type="button"
        className={buttonVariants({ variant: 'secondary', className: 'w-full' })}
        aria-disabled={action.blocked || undefined}
        onClick={() => {
          if (!action.blocked) void again();
        }}
      >
        {t('resendLink')}
      </button>
      {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
      <HesapBaglanti>
        <Link href={LOGIN_PATH}>{t('loginLink')}</Link>
      </HesapBaglanti>
    </>
  );
}

/** Yeni parola ve tekrarı: tekrar yalnız istemcide karşılaştırılır, gövdeye girmez. */
function samePassword(
  value: { new_password: string; new_password_repeat: string },
  ctx: z.RefinementCtx,
) {
  if (value.new_password !== value.new_password_repeat) {
    ctx.addIssue({ code: 'custom', path: ['new_password_repeat'], message: 'auth.reset.mismatch' });
  }
}

const smsConfirmSchema = z
  .object({
    code: filled(ConfirmPasswordResetSmsBody.shape.code),
    new_password: ConfirmPasswordResetSmsBody.shape.new_password,
    new_password_repeat: z.string(),
  })
  .superRefine(samePassword);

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
  const form = useApiForm(smsConfirmSchema, {
    code: '',
    new_password: '',
    new_password_repeat: '',
  });
  return (
    <>
      <HesapBaslik headingRef={focusOnMount}>{t('reset.smsTitle')}</HesapBaslik>
      <HesapMetin role="status">{t('reset.smsSentBody')}</HesapMetin>
      <ApiForm
        id="reset-sms"
        form={form}
        labels={{
          code: t('fields.smsCode'),
          new_password: t('fields.newPassword'),
          new_password_repeat: t('fields.newPasswordRepeat'),
        }}
        submit={async ({ code, new_password }) =>
          okData(await confirmPasswordResetSms({ email, code, new_password }))
        }
        onSuccess={onDone}
      >
        <OneTimeCodeField />
        <TextField name="new_password" type="password" autoComplete="new-password" required />
        <TextField
          name="new_password_repeat"
          type="password"
          autoComplete="new-password"
          required
        />
        <SubmitButton>{t('reset.confirmSubmit')}</SubmitButton>
      </ApiForm>
      <div className="-mt-3 flex flex-col">
        <ResendControl
          state={resend}
          onResend={() => void resend.run()}
          buttonClassName={metinDugmeClassName}
        >
          {t('reset.smsResend')}
        </ResendControl>
        <button type="button" onClick={onRestart} className={metinDugmeClassName}>
          {t('reset.smsRestart')}
        </button>
      </div>
    </>
  );
}

const newPasswordSchema = ConfirmPasswordResetBody.extend({
  new_password_repeat: z.string(),
}).superRefine(samePassword);

function NewPasswordForm({
  token,
  onDone,
  onInvalid,
}: {
  token: string;
  onDone: () => void;
  onInvalid: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(newPasswordSchema, {
    token,
    new_password: '',
    new_password_repeat: '',
  });
  const { mutateAsync } = useConfirmPasswordReset();
  return (
    <ApiForm
      id="reset-confirm"
      form={form}
      labels={{
        new_password: t('fields.newPassword'),
        new_password_repeat: t('fields.newPasswordRepeat'),
      }}
      submit={async ({ token: value, new_password }) => {
        try {
          return await mutateAsync({ data: { token: value, new_password } });
        } catch (error) {
          if (error instanceof ApiError && error.code === 'identity.invalid_token') onInvalid();
          throw error;
        }
      }}
      onSuccess={onDone}
    >
      <TextField name="new_password" type="password" autoComplete="new-password" required />
      <TextField name="new_password_repeat" type="password" autoComplete="new-password" required />
      <SubmitButton>{t('reset.confirmSubmit')}</SubmitButton>
    </ApiForm>
  );
}
