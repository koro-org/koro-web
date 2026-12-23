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
import { changeMyPassword } from '@/lib/api/generated/endpoints/identity/identity';
import { ChangeMyPasswordBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Parola değişikliği (`changeMyPassword`): `current_password` her hesapta yeniden doğrulama kanıtıdır, MFA'lı
 * hesapta ek olarak `reauth.totp_code` (03 §6.2). Başarıda Go diğer bütün oturumları kapatır (bu oturum açık
 * kalır). Parola kuralları Go'da (`identity.weak_password`, `identity.password_unchanged`).
 *
 * SMS adımı açık ve uygulama kapalıysa mevcut parolanın altında numaraya gelen kod da istenir (`PhoneCodeStep`; BE-318,
 * WEB-231). Reddedilen yeni parola kodu harcamaz, kod alanda kalır. Kod istek önbelleğine girmesin diye uç ham
 * fonksiyonla çağrılır (`secrets.test.ts`).
 */
const B = ChangeMyPasswordBody.shape;
const EMPTY = { current_password: '', phone_code: '', new_password: '', reauth: EMPTY_REAUTH };

export function PasswordChangeForm({
  mfaEnabled,
  smsMfaEnabled,
}: {
  mfaEnabled: boolean;
  smsMfaEnabled: boolean;
}) {
  const t = useTranslations('settings.password');
  const tAuth = useTranslations('auth.fields');
  const totpLabels = useReauthLabels('totp');
  const guard = useStepUpGuard();
  const [done, setDone] = useState(false);
  const phoneCode = usePhoneCodeRule(reauthKind(mfaEnabled), smsMfaEnabled);
  const schema = useMemo(
    () =>
      z.object({
        current_password: filled(B.current_password.unwrap()),
        phone_code: phoneCodeField(phoneCode.required),
        new_password: filled(B.new_password),
        reauth: reauthSchema(B.reauth, mfaEnabled ? 'totp' : 'none'),
      }),
    [mfaEnabled, phoneCode.required],
  );
  const form = useApiForm(schema, EMPTY);

  if (done) {
    return (
      <ResultPanel title={t('doneTitle')}>
        <p>{t('doneBody')}</p>
      </ResultPanel>
    );
  }
  return (
    <ApiForm
      id="password-change"
      form={form}
      labels={{
        current_password: t('current'),
        ...phoneCode.labels,
        new_password: t('new'),
        ...(mfaEnabled ? totpLabels : {}),
      }}
      submit={({ reauth, ...rest }) =>
        guard(() =>
          phoneCode.run(
            async () =>
              okData(await changeMyPassword({ ...rest, ...(mfaEnabled ? { reauth } : {}) })),
            () => form.setValue('phone_code', ''),
          ),
        )
      }
      onSuccess={() => {
        form.reset(EMPTY);
        setDone(true);
      }}
    >
      <TextField name="current_password" type="password" autoComplete="current-password" required />
      {/* Sheet `<main>` dışında: paragraf boşluğunun taban kuralı (`globals.css`) ulaşmaz, burada verilir. */}
      <div className="contents [:where(&_p)]:mb-4">
        <PhoneCodeStep rule={phoneCode} reauth="password" passwordField="current_password" />
      </div>
      <TextField
        name="new_password"
        type="password"
        autoComplete="new-password"
        hint={tAuth('passwordHint')}
        required
      />
      {mfaEnabled ? <ReauthField kind="totp" /> : null}
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
