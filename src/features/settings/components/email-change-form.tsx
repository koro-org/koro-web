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
  reauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRequestEmailChange } from '@/lib/api/generated/endpoints/identity/identity';
import { RequestEmailChangeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * E-posta değişikliği (`requestEmailChange`, yeniden doğrulamalı): yeni adrese onay bağlantısı (24 saat), mevcut
 * adrese bilgilendirme gider. Yeni adres başka hesapta kayıtlıysa da yanıt aynıdır (sızıntı yok); sonuç metni tek.
 * Onay `/dogrula/eposta-degisikligi` sayfasındadır.
 */
export function EmailChangeForm({
  currentEmail,
  mfaEnabled,
}: {
  currentEmail: string;
  mfaEnabled: boolean;
}) {
  const t = useTranslations('settings.email');
  const kind = reauthKind(mfaEnabled);
  const reauthLabels = useReauthLabels(kind);
  const guard = useStepUpGuard();
  const [sent, setSent] = useState(false);
  const { mutateAsync } = useRequestEmailChange();
  const schema = useMemo(
    () =>
      z.object({
        new_email: filled(RequestEmailChangeBody.shape.new_email),
        reauth: reauthSchema(RequestEmailChangeBody.shape.reauth, kind),
      }),
    [kind],
  );
  const form = useApiForm(schema, { new_email: '', reauth: EMPTY_REAUTH });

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
        labels={{ new_email: t('newEmail'), ...reauthLabels }}
        submit={(data) => guard(async () => okData(await mutateAsync({ data })))}
        onSuccess={() => setSent(true)}
      >
        <TextField name="new_email" type="email" autoComplete="email" spellCheck={false} required />
        <ReauthField kind={kind} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </>
  );
}
