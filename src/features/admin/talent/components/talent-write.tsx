'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { CreateTalentNeutralizationBody } from '@/lib/api/generated/zod/talent/talent.zod';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Talent yazma eylemi (nötrle, nötrlemeyi kaldır, ters kayıt; 03 §5.12 `k-flag · R`): tek metin alanı (`note` ya da
 * `reason`; kuralı ucun sözleşme şemasından `rule`: ≤ 500, BE-129) + yeniden doğrulama kanıtı, `Idempotency-Key`.
 * Erişim gerekçesi başlığı okumadan gelir (`headers`). Kanıt yalnız bu isteğin gövdesinde.
 */
const REAUTH = CreateTalentNeutralizationBody.shape.reauth;

export function TalentWriteForm<R>({
  id,
  field,
  rule,
  required,
  label,
  hint,
  submitLabel,
  reauth,
  headers,
  run,
  onDone,
  onCancel,
}: {
  id: string;
  field: 'note' | 'reason';
  /** Metnin sözleşme kuralı (`…Body.shape.note.unwrap()` …). */
  rule: z.ZodString;
  required: boolean;
  label: string;
  hint: string;
  submitLabel: string;
  reauth: ReauthKind;
  headers: Record<string, string>;
  run: (
    body: { note?: string; reason?: string; reauth: { password?: string; totp_code?: string } },
    headers: Record<string, string>,
  ) => Promise<R>;
  onDone: (result: R) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations('admin.talent.write');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const text = rule.trim();
  const form = useApiForm(
    z.object({
      text: required ? filled(text) : blankAsUndefined(text.optional()),
      reauth: reauthSchema(REAUTH, reauth),
    }),
    { text: '', reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ text: label, ...reauthLabels }}
      submit={(values) =>
        guard(async () => {
          const body = {
            ...(values.text ? { [field]: values.text } : {}),
            reauth: values.reauth,
          };
          return run(body, { ...headers, ...idempotency.headers(body) });
        })
      }
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      <TextAreaField name="text" hint={hint} rows={3} required={required} />
      <ReauthField kind={reauth} />
      <SubmitButton>{submitLabel}</SubmitButton>
      {onCancel ? (
        <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
          {t('cancel')}
        </button>
      ) : null}
    </ApiForm>
  );
}
