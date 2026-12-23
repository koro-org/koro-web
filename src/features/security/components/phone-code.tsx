'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useFormContext, useFormState } from 'react-hook-form';
import { z } from 'zod';

import { useStepUpGuard } from '@/components/forms/step-up';
import {
  OneTimeCodeField,
  ResendControl,
  SmsSentNotice,
} from '@/features/sms/components/sms-parts';
import { useSmsResend } from '@/features/sms/resend';
import { useRouter } from '@/i18n/navigation';
import { sendPhoneChangeCode } from '@/lib/api/generated/endpoints/identity/identity';
import type { SMSCodeSentDTO } from '@/lib/api/generated/model';
import {
  RemoveMyPhoneBody,
  SendPhoneChangeCodeBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';

import { EMPTY_REAUTH, type ReauthKind, reauthSchema } from '../reauth';

/**
 * Telefon faktörü değişiminde mevcut numaraya kod (BE-186, WEB-074). SMS ikinci adımı açık ve kanıt parolaysa
 * (`me.mfa_enabled === false`) üç eylem (numara değiştir, kaldır, SMS adımını kapat) `phone_code` ister; TOTP kanıtı
 * yeter, bu adım hiç görünmez. Doğrulama uygulaması kurulumunun onayı da aynı adımı çizer (`AuthenticatorStep`;
 * BE-314, WEB-224), parola ve e-posta değişikliği de (BE-318, WEB-231). Karar Go'nundur, sayfa verisi yalnız ipucu:
 * Go 403 `identity.phone_code_required` derse adım açılır ve odak kod alanına gider; kod gönderimi 409
 * `identity.phone_code_not_required` derse adım kapanır,
 * asıl eylem kullanıcının düğmesiyle kodsuz gider (kaldırma gibi eylem kendiliğinden yapılmaz). Yanlış kod (422) hesap
 * kilidine sayılır: alan boşalır, kod yeniden yazılmadan tekrar gönderilemez. Kod ve kanıt yalnız formun belleğinde,
 * uçlar Orval'ın ham fonksiyonlarıyla (`secrets.test.ts`).
 */
const CODE_REQUIRED_KEY = 'errors.identity.phone_code_required';

/** Üç uçta aynı gövde (`PhoneFactorInputBody`). */
const phoneCode = RemoveMyPhoneBody.shape.phone_code.unwrap();
const unused = z.string().transform(() => undefined);

export const phoneCodeField = (required: boolean) => (required ? filled(phoneCode) : unused);

export const phoneFactorSchema = (kind: ReauthKind, codeRequired: boolean) =>
  z.object({
    reauth: reauthSchema(RemoveMyPhoneBody.shape.reauth, kind),
    phone_code: phoneCodeField(codeRequired),
  });

export function usePhoneCodeRule(reauth: ReauthKind, smsMfaEnabled: boolean) {
  const t = useTranslations('security.phoneCode');
  const router = useRouter();
  /** Go'nun son cevabı sayfa verisinden önce gelir (başka oturumda SMS adımı değişmiş olabilir). */
  const [goSays, setGoSays] = useState<boolean>();
  const byPassword = reauth === 'password';
  const required = byPassword && (goSays ?? smsMfaEnabled);
  const answered = (value: boolean) => {
    setGoSays(value);
    router.refresh();
  };
  return {
    required,
    skipped: byPassword && goSays === false,
    labels: required ? { phone_code: t('code') } : {},
    notRequired: () => answered(false),
    /** Asıl çağrı: kod hatalarının yan etkileri; hata yine `ApiForm`'a gider. */
    async run<R>(call: () => Promise<R>, clearCode: () => void): Promise<R> {
      try {
        return await call();
      } catch (error) {
        if (error instanceof ApiError && error.code === 'identity.phone_code_required')
          answered(true);
        if (error instanceof ApiError && error.code === 'identity.invalid_sms_code') clearCode();
        throw error;
      }
    },
  };
}

export type PhoneCodeRule = ReturnType<typeof usePhoneCodeRule>;

/**
 * `ApiForm` içinde, kanıt alanından sonra: gerekmiyorsa hiçbir şey çizmez. `passwordField`: kanıt formun `reauth`
 * nesnesinde değil, kendi parola alanındaysa o alanın adı (parola değişikliğinin `current_password`'ü).
 */
export function PhoneCodeStep({
  rule,
  reauth,
  passwordField,
}: {
  rule: PhoneCodeRule;
  reauth: ReauthKind;
  passwordField?: string;
}) {
  const t = useTranslations('security.phoneCode');
  if (rule.skipped) return <p role="status">{t('notRequired')}</p>;
  if (!rule.required) return null;
  return (
    <PhoneCodeFields
      reauth={reauth}
      passwordField={passwordField}
      onNotRequired={rule.notRequired}
    />
  );
}

function PhoneCodeFields({
  reauth,
  passwordField,
  onNotRequired,
}: {
  reauth: ReauthKind;
  passwordField?: string;
  onNotRequired: () => void;
}) {
  const t = useTranslations('security.phoneCode');
  const guard = useStepUpGuard();
  const { control, getValues, setFocus, trigger } = useFormContext();
  const { errors, submitCount } = useFormState({ control });
  const [sent, setSent] = useState<SMSCodeSentDTO>();
  const resend = useSmsResend({
    send: async () => {
      const proof = reauthSchema(SendPhoneChangeCodeBody.shape.reauth, reauth).parse(
        passwordField
          ? { ...EMPTY_REAUTH, password: getValues(passwordField) }
          : getValues('reauth'),
      );
      try {
        return await guard(async () => okData(await sendPhoneChangeCode({ reauth: proof })));
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'identity.phone_code_not_required'))
          throw error;
        onNotRequired();
        return undefined;
      }
    },
  });

  // Hata özeti gönderim sayacı değişince odak alır; bu etki ondan sonra çalışır (özetin kardeşi, ondan sonra çizilir).
  const codeMissing = errors.root?.server?.message === CODE_REQUIRED_KEY;
  useEffect(() => {
    if (codeMissing) setFocus('phone_code');
  }, [codeMissing, submitCount, setFocus]);

  const sendCode = async () => {
    if (!(await trigger(passwordField ?? 'reauth', { shouldFocus: true }))) return;
    const result = await resend.run();
    if (result) setSent(result);
  };

  return (
    <>
      <p>{t('intro')}</p>
      <ResendControl state={resend} onResend={() => void sendCode()}>
        {sent ? t('resend') : t('send')}
      </ResendControl>
      {sent ? <SmsSentNotice phoneHint={sent.phone_hint} expiresAt={sent.expires_at} /> : null}
      <OneTimeCodeField name="phone_code" hint={t('codeHint')} />
      <p>{t('noAccess')}</p>
    </>
  );
}
