'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  PhoneCodeStep,
  phoneCodeField,
  usePhoneCodeRule,
} from '@/features/security/components/phone-code';
import {
  EMPTY_REAUTH,
  ReauthField,
  reauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { requestEmailChange } from '@/lib/api/generated/endpoints/identity/identity';
import { RequestEmailChangeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

const EMPTY = { new_email: '', reauth: EMPTY_REAUTH, phone_code: '' };

/**
 * E-posta değişikliği (`requestEmailChange`, yeniden doğrulamalı): yeni adrese onay bağlantısı (24 saat), mevcut
 * adrese bilgilendirme gider. Yeni adres başka hesapta kayıtlıysa da yanıt aynıdır (sızıntı yok); sonuç metni tek.
 * Onay `/dogrula/eposta-degisikligi` sayfasındadır.
 *
 * SMS adımı açık ve uygulama kapalıysa paroladan sonra numaraya gelen kod da istenir (`PhoneCodeStep`; BE-318, WEB-231).
 * Reddedilen adres kodu harcamaz, kod alanda kalır. Kod istek önbelleğine girmesin diye uç ham fonksiyonla çağrılır
 * (`secrets.test.ts`).
 */
export function EmailChangeForm({
  currentEmail,
  mfaEnabled,
  smsMfaEnabled,
}: {
  currentEmail: string;
  mfaEnabled: boolean;
  smsMfaEnabled: boolean;
}) {
  const t = useTranslations('settings.email');
  const kind = reauthKind(mfaEnabled);
  const reauthLabels = useReauthLabels(kind);
  const guard = useStepUpGuard();
  const [sent, setSent] = useState(false);
  const phoneCode = usePhoneCodeRule(kind, smsMfaEnabled);
  const schema = useMemo(
    () =>
      z.object({
        new_email: filled(RequestEmailChangeBody.shape.new_email),
        reauth: reauthSchema(RequestEmailChangeBody.shape.reauth, kind),
        phone_code: phoneCodeField(phoneCode.required),
      }),
    [kind, phoneCode.required],
  );
  const form = useApiForm(schema, EMPTY);

  if (sent) {
    return (
      <ResultPanel title={t('sentTitle')}>
        <p>{t('sentBody')}</p>
      </ResultPanel>
    );
  }
  return (
    <>
      <p>{t('current', { email: currentEmail })}</p>
      <ApiForm
        id="email-change"
        form={form}
        labels={{ new_email: t('newEmail'), ...reauthLabels, ...phoneCode.labels }}
        submit={(data) =>
          guard(() =>
            phoneCode.run(
              async () => okData(await requestEmailChange(data)),
              () => form.setValue('phone_code', ''),
            ),
          )
        }
        onSuccess={() => {
          form.reset(EMPTY);
          setSent(true);
        }}
      >
        <TextField name="new_email" type="email" autoComplete="email" spellCheck={false} required />
        <ReauthField kind={kind} />
        <PhoneCodeStep rule={phoneCode} reauth={kind} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </>
  );
}
