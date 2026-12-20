'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ResendEmailVerificationBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { useApiForm } from '@/lib/forms/use-api-form';

import { accountEmail } from '../account-fields';

/**
 * Yalnız e-posta isteyen, yanıtı her zaman 202 olan sızıntısız istek (`resendEmailVerification`; gövde `{ email }`).
 * Sonuç ekranı çağıranındır (`onSent`) ve adresin kayıtlı olup olmamasından bağımsızdır. Parola sıfırlama isteği kanal
 * seçimiyle kendi formunda (`password-reset.tsx`, WEB-063).
 */
const schema = z.object({ email: accountEmail(ResendEmailVerificationBody.shape.email) });

export function EmailRequestForm({
  id,
  send,
  submitLabel,
  onSent,
}: {
  id: string;
  send: (body: { email: string }) => Promise<unknown>;
  submitLabel: ReactNode;
  onSent: () => void;
}) {
  const t = useTranslations('auth');
  const form = useApiForm(schema, { email: '' });
  return (
    <ApiForm
      errorFocus="firstField"
      id={id}
      form={form}
      labels={{ email: t('fields.email') }}
      submit={send}
      onSuccess={onSent}
    >
      <TextField name="email" type="email" autoComplete="email" spellCheck={false} required />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
