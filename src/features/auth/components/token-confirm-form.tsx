'use client';

import type { ReactNode } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { ConfirmEmailBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * E-posta bağlantısındaki belirteci (`#token=`) onaylayan tek düğmeli form (`confirmEmail`,
 * `confirmEduVerification` …; gövdeleri aynı: `{ token }`). Belirteç görünmeyen alandır: biçim hatası ya da Go'nun
 * `identity.invalid_token` yanıtı form düzeyinde gösterilir. Düğmeye basılmadan istek gitmez.
 */
export function TokenConfirmForm({
  id,
  token,
  confirm,
  onConfirmed,
  children,
}: {
  id: string;
  token: string;
  confirm: (body: { token: string }) => Promise<unknown>;
  onConfirmed: () => void;
  children: ReactNode;
}) {
  const form = useApiForm(ConfirmEmailBody, { token });
  return (
    <ApiForm id={id} form={form} labels={{}} submit={confirm} onSuccess={onConfirmed}>
      <SubmitButton>{children}</SubmitButton>
    </ApiForm>
  );
}
