'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { ResendEmailVerificationBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Yalnız e-posta isteyen, yanıtı her zaman 202 olan sızıntısız istek (`resendEmailVerification`; gövde `{ email }`).
 * Sonuç metni adresin kayıtlı olup olmamasından bağımsızdır. Parola sıfırlama isteği kanal seçimiyle kendi formunda
 * (`password-reset.tsx`, WEB-063).
 */
const schema = z.object({ email: filled(ResendEmailVerificationBody.shape.email) });

export function EmailRequestForm({
  id,
  send,
  submitLabel,
  doneTitle,
  doneBody,
}: {
  id: string;
  send: (body: { email: string }) => Promise<unknown>;
  submitLabel: ReactNode;
  doneTitle: ReactNode;
  doneBody: ReactNode;
}) {
  const t = useTranslations('auth');
  const [sent, setSent] = useState(false);
  const form = useApiForm(schema, { email: '' });
  if (sent) {
    return (
      <ResultPanel title={doneTitle}>
        <p>{doneBody}</p>
      </ResultPanel>
    );
  }
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ email: t('fields.email') }}
      submit={send}
      onSuccess={() => setSent(true)}
    >
      <TextField name="email" type="email" autoComplete="email" spellCheck={false} required />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
