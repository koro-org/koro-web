'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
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
  completePasswordResetSms,
  requestPasswordReset,
  useConfirmPasswordReset,
  verifyPasswordResetSmsCode,
} from '@/lib/api/generated/endpoints/identity/identity';
import {
  CompletePasswordResetSmsBody,
  ConfirmPasswordResetBody,
  RequestPasswordResetBody,
  VerifyPasswordResetSmsCodeBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { LOGIN_PATH } from '@/lib/routes';

import { accountEmail } from '../account-fields';
import { clearHashToken, useHashToken } from '../hash-token';
import { rememberRegistration, takeRegistrationPath } from '../pending-registration';
import { HesapBaglanti, HesapBaslik, HesapDurumu, HesapMetin, metinDugmeClassName } from './hesap';

/**
 * `/sifre-sifirla` (koro-design B16, WEB-110; bağlantı `/auth/reset-password#token=…`). Belirteç yoksa sıfırlama isteği
 * (`requestPasswordReset`, her zaman 202): e-postayla bağlantı (30 dk, varsayılan) ya da "Kodu SMS ile gönder"
 * (`channel: sms`, BE-172). Go SMS'i yalnız sahibi ayarlardan açmış uygun hesaba (BE-186) gönderir, gerisine aynı
 * yanıtla e-posta bağlantısı; ekran tek tip metinle hem kod formunu hem e-posta yolunu söyler (hesap, numara, tercih
 * var mı sızmaz; yanıta göre dal yok). SMS iki adımdır (BE-240, WEB-127; `SmsReset`): kod (`verifyPasswordResetSmsCode`,
 * `email, code`; adres yalnız bellekte, formda yeniden sorulmaz) → yeni parola (`completePasswordResetSms`,
 * `reset_token, new_password`). Belirteç e-postadaki bağlantıdaysa yeni parola (`confirmPasswordReset`); Go belirteci
 * reddederse (`identity.invalid_token`) "Bu bağlantı geçersiz ya da kullanılmış." ekranı. Yeni parola iki kez yazılır
 * (yalnız istemcide karşılaştırılır); kural Go'nun (BE-237: sabit sayı yok, ipucu yalnız hatada). İki yolda da Go
 * hesabın bütün oturumlarını kapatır. Aynı adresle yeniden kayıtta da bu bağlantı gelir (BE-268) ve sayfa hangisi olduğunu
 * bilmez: bağlantı yolunun metinleri iki duruma da uyar ("Parolanı belirle", `link*`), SMS yolu yalnız sıfırlamadır.
 * 429 `Retry-After` ortak form/eylem kalıbından.
 */
type View = 'auto' | 'request' | 'invalid' | 'done' | 'linkDone';

export function PasswordReset({ returnTo }: { returnTo?: string } = {}) {
  const t = useTranslations('auth.reset');
  const verify = useTranslations('auth.verify');
  const token = useHashToken();
  const [view, setView] = useState<View>('auto');
  const [next, setNext] = useState<string>();
  const target = next ?? returnTo;
  const login = target ? { pathname: LOGIN_PATH, query: { next: target } } : LOGIN_PATH;
  const button = buttonVariants({ className: 'w-full' });
  const request = () => {
    clearHashToken();
    setView('request');
  };

  if (token === undefined) return <HesapBaslik>{t('title')}</HesapBaslik>;
  if (view === 'done' || view === 'linkDone') {
    return (
      <HesapDurumu
        icon="onay"
        title={t(view === 'done' ? 'doneTitle' : 'linkDoneTitle')}
        headingRef={focusOnMount}
        role="status"
        action={
          <Link href={login} className={button}>
            {next ? verify('returnToEvent') : t('loginLink')}
          </Link>
        }
      >
        {t(view === 'done' ? 'doneBody' : 'linkDoneBody')}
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
        <HesapBaslik>{t('linkTitle')}</HesapBaslik>
        <NewPasswordForm
          token={token}
          onDone={() => {
            clearHashToken();
            setNext(takeRegistrationPath());
            setView('linkDone');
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
  return <ResetRequest login={login} focus={view === 'request'} onDone={() => setView('done')} />;
}

const requestSchema = z.object({
  email: accountEmail(RequestPasswordResetBody.shape.email),
  channel: RequestPasswordResetBody.shape.channel,
});

type Requested = { channel: 'email' | 'sms'; email: string };

type LoginTarget = string | { pathname: string; query: { next: string } };

function ResetRequest({
  focus,
  onDone,
  login,
}: {
  focus: boolean;
  onDone: () => void;
  login: LoginTarget;
}) {
  const t = useTranslations('auth');
  const [requested, setRequested] = useState<Requested>();
  // SMS adımlarından istek formuna dönüldü: başlık odak alır (düğme ekrandan kalktı). Form değerleri (adres, kanal)
  // react-hook-form'da kalır; yeniden istemek tek tık.
  const [restarted, setRestarted] = useState(false);
  const form = useApiForm(requestSchema, { email: '', channel: 'email' });
  const sms = useWatch({ control: form.control, name: 'channel' }) === 'sms';
  // Yeniden gönderim (kod ekranında) aynı adresle ve ilk gönderimin geri sayımıyla.
  const smsEmail = requested?.channel === 'sms' ? requested.email : '';
  const resend = useSmsResend({
    send: async () => okData(await requestPasswordReset({ email: smsEmail, channel: 'sms' })),
  });

  if (requested?.channel === 'email') {
    return <EmailSent login={login} email={requested.email} />;
  }
  if (requested?.channel === 'sms') {
    return (
      <SmsReset
        email={requested.email}
        resend={resend}
        onDone={onDone}
        onRestart={() => {
          setRestarted(true);
          setRequested(undefined);
        }}
      />
    );
  }
  return (
    <>
      <HesapBaslik headingRef={focus || restarted ? focusOnMount : undefined}>
        {t('reset.title')}
      </HesapBaslik>
      <ApiForm
        errorFocus="firstField"
        id="reset-request"
        form={form}
        labels={{ email: t('reset.email'), channel: t('reset.channel') }}
        submit={async (data) => okData(await requestPasswordReset(data))}
        onSuccess={(_, values) => {
          rememberRegistration();
          if (values.channel === 'sms') resend.markSent();
          setRequested({ channel: values.channel ?? 'email', email: values.email });
        }}
      >
        <TextField name="email" type="email" autoComplete="email" spellCheck={false} required />
        <RadioGroup
          name="channel"
          appearance="satir"
          hint={t(sms ? 'reset.smsHint' : 'reset.emailHint')}
          options={[
            { value: 'email', label: t('reset.channelEmail') },
            { value: 'sms', label: t('reset.channelSms') },
          ]}
        />
        <SubmitButton>{t(sms ? 'reset.smsSubmit' : 'reset.requestSubmit')}</SubmitButton>
      </ApiForm>
      <HesapBaglanti>
        <Link href={login}>{t('reset.backToLogin')}</Link>
      </HesapBaglanti>
    </>
  );
}

/** "E-postanı kontrol et." (sonuç her durumda aynı) + aynı adrese yeniden gönder + "Giriş yap". */
function EmailSent({ email, login }: { email: string; login: LoginTarget }) {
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
        <Link href={login}>{t('loginLink')}</Link>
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

/**
 * Go belirteci reddederse (`identity.invalid_token`: bilinmeyen, kullanılmış, süresi dolmuş) `onInvalid` ekranı değiştirir;
 * hata yine `ApiForm`'a gider (form o anda sökülür). Parola politikası reddi (`identity.weak_password` …) alana yazılır,
 * belirteç harcanmaz: aynı ekranda yeniden denenir.
 */
async function rejectingInvalidToken<T>(send: () => Promise<T>, onInvalid: () => void): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof ApiError && error.code === 'identity.invalid_token') onInvalid();
    throw error;
  }
}

/** İki yolun (e-posta bağlantısı, SMS) ortak yeni parola alanları ve gönder düğmesi. */
function NewPasswordFields({ submit }: { submit: string }) {
  return (
    <>
      <TextField name="new_password" type="password" autoComplete="new-password" required />
      <TextField name="new_password_repeat" type="password" autoComplete="new-password" required />
      <SubmitButton>{submit}</SubmitButton>
    </>
  );
}

function useNewPasswordLabels() {
  const t = useTranslations('auth.fields');
  return { new_password: t('newPassword'), new_password_repeat: t('newPasswordRepeat') };
}

/**
 * SMS ile sıfırlama (BE-240, WEB-127; koro-design `sifre-sifirla` `kod` → `yeni` → `tamam`, süre dolarsa `suresi`).
 * Kod doğrulanınca Go'nun `reset_token`'ı (10 dk, tek kullanım) **yalnız bu bileşenin durumunda** tutulur ve yalnız
 * `completePasswordResetSms` gövdesine girer: adres, çerez, tarayıcı deposu, form değeri, TanStack önbelleği (ham Orval
 * fonksiyonları), log yok (`features/security/secrets.test.ts`). Bileşen sökülünce (parola değişti, başa dönüldü,
 * sayfadan çıkıldı) belirteç de gider. JS'siz yol yok: formlar hidrasyondan önce gönderilmez (WEB-051, `ClientForm`).
 */
type SmsStep = { step: 'code' } | { step: 'password'; resetToken: string } | { step: 'expired' };

function SmsReset({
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
  const t = useTranslations('auth.reset');
  const [state, setState] = useState<SmsStep>({ step: 'code' });

  if (state.step === 'expired') {
    return (
      <HesapDurumu
        icon="saat"
        tone="hata"
        title={t('smsExpiredTitle')}
        headingRef={focusOnMount}
        action={
          <button
            type="button"
            className={buttonVariants({ className: 'w-full' })}
            onClick={onRestart}
          >
            {t('smsExpiredAction')}
          </button>
        }
      >
        {t('smsExpiredBody')}
      </HesapDurumu>
    );
  }
  if (state.step === 'password') {
    return (
      <SmsNewPassword
        resetToken={state.resetToken}
        onDone={onDone}
        onExpired={() => setState({ step: 'expired' })}
      />
    );
  }
  return (
    <SmsCodeStep
      email={email}
      resend={resend}
      onVerified={(resetToken) => setState({ step: 'password', resetToken })}
      onRestart={onRestart}
    />
  );
}

const smsCodeSchema = z.object({ code: filled(VerifyPasswordResetSmsCodeBody.shape.code) });

/**
 * 1. adım: yalnız kod (`verifyPasswordResetSmsCode {email, code}`). Yanlış/kullanılmış/süresi dolmuş kod, bilinmeyen
 * adres, tavanı dolmuş hesap Go'da aynı 422 `identity.invalid_sms_code` (`body.code` → kod alanı); 429 `Retry-After`.
 */
function SmsCodeStep({
  email,
  resend,
  onVerified,
  onRestart,
}: {
  email: string;
  resend: SmsResend<unknown>;
  onVerified: (resetToken: string) => void;
  onRestart: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(smsCodeSchema, { code: '' });
  return (
    <>
      <HesapBaslik headingRef={focusOnMount}>{t('reset.smsTitle')}</HesapBaslik>
      <HesapMetin role="status">{t('reset.smsSentBody')}</HesapMetin>
      <ApiForm
        errorFocus="firstField"
        id="reset-sms-code"
        form={form}
        labels={{ code: t('fields.smsCode') }}
        submit={async ({ code }) => okData(await verifyPasswordResetSmsCode({ email, code }))}
        onSuccess={(grant) => onVerified(grant.reset_token)}
      >
        <OneTimeCodeField />
        <SubmitButton>{t('reset.smsVerifySubmit')}</SubmitButton>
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

const smsPasswordSchema = z
  .object({
    new_password: CompletePasswordResetSmsBody.shape.new_password,
    new_password_repeat: z.string(),
  })
  .superRefine(samePassword);

/** 2. adım: yeni parola (`completePasswordResetSms {reset_token, new_password}` → 204, Go bütün oturumları kapatır). */
function SmsNewPassword({
  resetToken,
  onDone,
  onExpired,
}: {
  resetToken: string;
  onDone: () => void;
  onExpired: () => void;
}) {
  const t = useTranslations('auth.reset');
  const labels = useNewPasswordLabels();
  const form = useApiForm(smsPasswordSchema, { new_password: '', new_password_repeat: '' });
  return (
    <>
      <HesapBaslik headingRef={focusOnMount}>{t('newTitle')}</HesapBaslik>
      <ApiForm
        errorFocus="firstField"
        id="reset-sms-password"
        form={form}
        labels={labels}
        submit={({ new_password }) =>
          rejectingInvalidToken(
            async () =>
              okData(await completePasswordResetSms({ reset_token: resetToken, new_password })),
            onExpired,
          )
        }
        onSuccess={onDone}
      >
        <NewPasswordFields submit={t('confirmSubmit')} />
      </ApiForm>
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
  const t = useTranslations('auth.reset');
  const labels = useNewPasswordLabels();
  const form = useApiForm(newPasswordSchema, {
    token,
    new_password: '',
    new_password_repeat: '',
  });
  const { mutateAsync } = useConfirmPasswordReset();
  return (
    <ApiForm
      errorFocus="firstField"
      id="reset-confirm"
      form={form}
      labels={labels}
      submit={({ token: value, new_password }) =>
        rejectingInvalidToken(
          () => mutateAsync({ data: { token: value, new_password } }),
          onInvalid,
        )
      }
      onSuccess={onDone}
    >
      <NewPasswordFields submit={t('linkSubmit')} />
    </ApiForm>
  );
}
