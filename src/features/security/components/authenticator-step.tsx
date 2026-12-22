'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { QrCode } from '@/components/qr-code';
import { buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import type { ConfirmInputBody, RecoveryCodesDTO } from '@/lib/api/generated/model';
import { ConfirmTotpBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { EMPTY_REAUTH, ReauthField, reauthSchema, useReauthLabels } from '../reauth';
import { PhoneCodeStep, phoneCodeField, type PhoneCodeRule } from './phone-code';

/**
 * Yeni sırrı uygulamaya ekleme ve ilk kodla onaylama: kurulum (`MfaSection`) ve uygulama değiştirme
 * (`AuthenticatorChange`, WEB-221) aynı adımı çizer. Sır yalnız çağıranın durumundadır; `otpauth://` URI'si yalnız
 * tarayıcıda QR olarak çizilir (Q-19), bağlantı ya da metin olarak sayfaya girmez. Parola her onayda yeniden istenir
 * (06 H-46). Vazgeç formun içinde: istek sürerken öteki alanlarla birlikte kilitlenir (`lockForm`).
 *
 * `phoneCode` (yalnız kurulum; BE-314, WEB-224): SMS adımı açıkken mevcut numaraya gelen kod da istenir; sıra parola,
 * numara kodu, uygulama kodu olur. İki kod alanı varken yanlış kodun iletisi kendi alanına bağlanır; yalnız yanlış
 * numara kodu boşalır.
 */
export type AuthenticatorSecret = { secret: string; uri: string };

/** Go'nun yanıtından yalnız ekranda gereken iki değer. */
export const secretOf = (result: {
  secret_base32: string;
  otpauth_uri: string;
}): AuthenticatorSecret => ({ secret: result.secret_base32, uri: result.otpauth_uri });

const confirmSchema = (phoneCodeRequired: boolean) =>
  z.object({
    code: filled(ConfirmTotpBody.shape.code),
    reauth: reauthSchema(ConfirmTotpBody.shape.reauth, 'password'),
    phone_code: phoneCodeField(phoneCodeRequired),
  });
const EMPTY = { code: '', reauth: EMPTY_REAUTH, phone_code: '' };

const CODE_FIELDS: Readonly<Record<string, string>> = {
  'identity.invalid_mfa_code': 'code',
  'identity.invalid_sms_code': 'phone_code',
};

/** Go yanlış kodun alanını yazmaz, yalnız hata kodunu verir: iletiyi o alana bağlar. */
function onCodeField(error: unknown): unknown {
  const field = error instanceof ApiError ? CODE_FIELDS[error.code ?? ''] : undefined;
  if (!(error instanceof ApiError) || !error.problem || !field) return error;
  const problem = { ...error.problem, errors: [{ location: `body.${field}` }] };
  return new ApiError(error.status, problem, error.retryAfter);
}

export function AuthenticatorStep({
  id,
  titleId,
  secret,
  texts,
  children,
  confirm,
  phoneCode,
  onCodes,
  onCancel,
}: {
  id: string;
  titleId?: string;
  secret: AuthenticatorSecret;
  texts: { title: string; intro: string; code: string; submit: string; cancel: string };
  /** Anahtarın altındaki notlar. */
  children: ReactNode;
  confirm: (data: ConfirmInputBody) => Promise<RecoveryCodesDTO>;
  phoneCode?: PhoneCodeRule;
  onCodes: (codes: string[]) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('security.mfa');
  const tSecurity = useTranslations('security');
  const passwordLabels = useReauthLabels('password');
  const guard = useStepUpGuard();
  const twoCodes = phoneCode?.required ?? false;
  const form = useApiForm(confirmSchema(twoCodes), EMPTY);
  const send = async (data: ConfirmInputBody) => {
    if (!phoneCode) return confirm(data);
    try {
      return await phoneCode.run(
        () => confirm(data),
        () => form.setValue('phone_code', ''),
      );
    } catch (error) {
      throw twoCodes ? onCodeField(error) : error;
    }
  };
  // Kod gerekmediği sonradan anlaşılırsa alanlar yer değiştirmez.
  const codeLast = twoCodes || (phoneCode?.skipped ?? false);
  const appCode = (
    <TextField
      name="code"
      autoComplete="one-time-code"
      inputMode="numeric"
      spellCheck={false}
      autoCapitalize="off"
      required
    />
  );
  return (
    <>
      <h3 id={titleId} tabIndex={-1} ref={focusOnMount}>
        {texts.title}
      </h3>
      <p>{texts.intro}</p>
      <QrCode value={secret.uri} label={t('qrLabel')} />
      <p>
        {t('secretLabel')} <code translate="no">{groupSecret(secret.secret)}</code>
      </p>
      {children}
      <p>{tSecurity('secondStepNote')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={
          codeLast
            ? { ...passwordLabels, ...phoneCode?.labels, code: texts.code }
            : { code: texts.code, ...passwordLabels }
        }
        submit={(data) => guard(() => send(data))}
        onSuccess={(result) => {
          form.reset(EMPTY);
          onCodes(result.recovery_codes);
        }}
      >
        {codeLast ? null : appCode}
        <ReauthField kind="password" />
        {phoneCode ? <PhoneCodeStep rule={phoneCode} reauth="password" /> : null}
        {codeLast ? appCode : null}
        <SubmitButton>{texts.submit}</SubmitButton>
        <p className="mt-4">
          <button
            type="button"
            onClick={onCancel}
            className={buttonVariants({ variant: 'outline' })}
          >
            {texts.cancel}
          </button>
        </p>
      </ApiForm>
    </>
  );
}

/** Akış başa döndü (süre doldu ya da yerine yenisi başladı): başlangıç formunun üstünde, odak burada. */
export function RestartNotice({ children }: { children: ReactNode }) {
  return (
    <Notice
      role="alert"
      variant="warning"
      className="mb-4 [&>p:last-child]:mb-0"
      tabIndex={-1}
      ref={focusOnMount}
    >
      {children}
    </Notice>
  );
}

/** `ABCD EFGH …`: elle girişte okunabilirlik için dörtlü gruplar (değer değişmez). */
export function groupSecret(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}
