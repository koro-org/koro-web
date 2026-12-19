'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/** Orval'ın ürettiği `{ reason, reauth }` gövde şeması (gerekçe + yeniden doğrulama isteyen R uçları). */
type ReasonReauthContract = z.ZodObject<{
  reason: z.ZodString;
  reauth: Parameters<typeof reauthSchema>[0];
}>;

/**
 * Gerekçe + yeniden doğrulama kanıtı isteyen tek eylem formu (org'u askıya al / yeniden etkinleştir …; 03 §6.2). Kural
 * ucun sözleşme şemasından (`contract`); gönderim `ApiForm` kalıbıyla (çift gönderim, koşul kapısı, MFA adımı) ve
 * `Idempotency-Key` ile (aynı gövde = aynı anahtar). Kanıt yalnız bu isteğin gövdesinde.
 */
export function ReasonReauthForm<R>({
  id,
  contract,
  reauth,
  reasonLabel,
  reasonHint,
  submitLabel,
  destructive = false,
  run,
  onDone,
}: {
  id: string;
  contract: ReasonReauthContract;
  reauth: ReauthKind;
  reasonLabel: string;
  reasonHint?: string;
  submitLabel: string;
  destructive?: boolean;
  run: (
    body: { reason: string; reauth: { password?: string; totp_code?: string } },
    headers: Record<string, string>,
  ) => Promise<R>;
  onDone: (result: R) => void | Promise<void>;
}) {
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const t = useTranslations('admin.common');
  const form = useApiForm(
    z.object({
      reason: contract.shape.reason,
      reauth: reauthSchema(contract.shape.reauth, reauth),
    }),
    { reason: '', reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ reason: reasonLabel, ...reauthLabels }}
      submit={(body) => guard(() => run(body, idempotency.headers(body)))}
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      <TextAreaField name="reason" hint={reasonHint ?? t('reasonHint')} rows={3} required />
      <ReauthField kind={reauth} />
      <SubmitButton destructive={destructive}>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
