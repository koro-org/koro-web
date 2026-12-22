'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { verifyMfa } from '@/lib/api/generated/endpoints/identity/identity';
import { VerifyMfaBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ApiForm } from './api-form';
import { SubmitButton, TextField } from './fields';

export type StepUpFormProps = { onDone: (verified: boolean) => void };

const stepUpSchema = z.object({ code: filled(VerifyMfaBody.shape.code) });

/** Doğrulama penceresinin kod formu; pencere açılınca iner (`step-up.tsx`). */
export function StepUpForm({ onDone }: StepUpFormProps) {
  const t = useTranslations('security.stepUp');
  const form = useApiForm(stepUpSchema, { code: '' });
  return (
    <ApiForm
      id="step-up"
      form={form}
      labels={{ code: t('code') }}
      // Ham fonksiyon (mutation önbelleği yok); kod yalnız bu isteğin gövdesinde.
      submit={async (data) => okData(await verifyMfa(data))}
      onSuccess={() => onDone(true)}
    >
      <TextField
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        spellCheck={false}
        autoCapitalize="off"
        required
      />
      <DialogFooter className="mt-4">
        <Button variant="secondary" onClick={() => onDone(false)}>
          {t('cancel')}
        </Button>
        <SubmitButton>{t('submit')}</SubmitButton>
      </DialogFooter>
    </ApiForm>
  );
}
