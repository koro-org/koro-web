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
import type { ConfirmInputBody, RecoveryCodesDTO } from '@/lib/api/generated/model';
import { ConfirmTotpBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { EMPTY_REAUTH, ReauthField, reauthSchema, useReauthLabels } from '../reauth';

/**
 * Yeni sırrı uygulamaya ekleme ve ilk kodla onaylama: kurulum (`MfaSection`) ve uygulama değiştirme
 * (`AuthenticatorChange`, WEB-221) aynı adımı çizer. Sır yalnız çağıranın durumundadır; `otpauth://` URI'si yalnız
 * tarayıcıda QR olarak çizilir (Q-19), bağlantı ya da metin olarak sayfaya girmez. Parola her onayda yeniden istenir
 * (06 H-46). Vazgeç formun içinde: istek sürerken öteki alanlarla birlikte kilitlenir (`lockForm`).
 */
export type AuthenticatorSecret = { secret: string; uri: string };

/** Go'nun yanıtından yalnız ekranda gereken iki değer. */
export const secretOf = (result: {
  secret_base32: string;
  otpauth_uri: string;
}): AuthenticatorSecret => ({ secret: result.secret_base32, uri: result.otpauth_uri });

const confirmSchema = z.object({
  code: filled(ConfirmTotpBody.shape.code),
  reauth: reauthSchema(ConfirmTotpBody.shape.reauth, 'password'),
});

export function AuthenticatorStep({
  id,
  titleId,
  secret,
  texts,
  children,
  confirm,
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
  onCodes: (codes: string[]) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('security.mfa');
  const tSecurity = useTranslations('security');
  const passwordLabels = useReauthLabels('password');
  const guard = useStepUpGuard();
  const form = useApiForm(confirmSchema, { code: '', reauth: EMPTY_REAUTH });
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
        labels={{ code: texts.code, ...passwordLabels }}
        submit={(data) => guard(() => confirm(data))}
        onSuccess={(result) => {
          form.reset({ code: '', reauth: EMPTY_REAUTH });
          onCodes(result.recovery_codes);
        }}
      >
        <TextField
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          spellCheck={false}
          autoCapitalize="off"
          required
        />
        <ReauthField kind="password" />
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

/** `ABCD EFGH …`: elle girişte okunabilirlik için dörtlü gruplar (değer değişmez). */
export function groupSecret(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}
