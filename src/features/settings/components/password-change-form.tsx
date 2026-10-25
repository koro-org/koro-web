'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  EMPTY_REAUTH,
  ReauthField,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useChangeMyPassword } from '@/lib/api/generated/endpoints/identity/identity';
import { ChangeMyPasswordBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Parola değişikliği (`changeMyPassword`): `current_password` her hesapta yeniden doğrulama kanıtıdır, MFA'lı
 * hesapta ek olarak `reauth.totp_code` (03 §6.2). Başarıda Go diğer bütün oturumları kapatır (bu oturum açık
 * kalır). Parola kuralları Go'da (`identity.weak_password`, `identity.password_unchanged`).
 */
const B = ChangeMyPasswordBody.shape;

export function PasswordChangeForm({ mfaEnabled }: { mfaEnabled: boolean }) {
  const t = useTranslations('settings.password');
  const tAuth = useTranslations('auth.fields');
  const totpLabels = useReauthLabels('totp');
  const guard = useStepUpGuard();
  const [done, setDone] = useState(false);
  const { mutateAsync } = useChangeMyPassword();
  const schema = useMemo(
    () =>
      z.object({
        current_password: filled(B.current_password.unwrap()),
        new_password: filled(B.new_password),
        reauth: reauthSchema(B.reauth, mfaEnabled ? 'totp' : 'none'),
      }),
    [mfaEnabled],
  );
  const form = useApiForm(schema, {
    current_password: '',
    new_password: '',
    reauth: EMPTY_REAUTH,
  });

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
        new_password: t('new'),
        ...(mfaEnabled ? totpLabels : {}),
      }}
      submit={({ reauth, ...rest }) =>
        guard(async () =>
          okData(await mutateAsync({ data: { ...rest, ...(mfaEnabled ? { reauth } : {}) } })),
        )
      }
      onSuccess={() => setDone(true)}
    >
      <TextField name="current_password" type="password" autoComplete="current-password" required />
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
