'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DecideUniversityOfferingApprovalBody } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Onay/ret kararı formu (WEB-014): kulüp teklifinin üniversite onayı (`decideUniversityOfferingApproval`, not
 * `note`) ve kulüp sahiplik talebi (`adminDecideClubClaim`, not `decision_note`) aynı kalıbı kullanır. Karar açıkça
 * seçilir (varsayılan yok); not her iki uçta da Go'da isteğe bağlıdır, kuralı sözleşme şemasından gelir. Gönderim
 * `ApiForm` kalıbıyla (çift gönderim, koşul kapısı, MFA adımı; temsilci rolü MFA'lı oturum ister) ve
 * `Idempotency-Key` ile (aynı gövde = aynı anahtar).
 */
const DECISION = DecideUniversityOfferingApprovalBody.shape.decision;
export type Decision = z.infer<typeof DECISION>;
export type DecisionBody<N extends string> = { decision: Decision } & Partial<Record<N, string>>;

export function DecisionForm<N extends string, R>({
  id,
  legend,
  noteField,
  note,
  noteLabel,
  noteHint,
  submitLabel,
  run,
  onDone,
}: {
  id: string;
  legend: string;
  /** Gövdedeki not alanının adı (Go hatası `body.<noteField>` alana bağlanır). */
  noteField: N;
  /** Not alanının sözleşme şeması (isteğe bağlı metin). */
  note: z.ZodOptional<z.ZodString>;
  noteLabel: string;
  noteHint: string;
  submitLabel: string;
  run: (body: DecisionBody<N>, headers: Record<string, string>) => Promise<R>;
  onDone: (result: R) => void | Promise<void>;
}) {
  const t = useTranslations('university.decision');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const schema = z.object({ decision: DECISION, [noteField]: blankAsUndefined(note) });
  const form = useApiForm(schema, { [noteField]: '' });
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ decision: legend, [noteField]: noteLabel }}
      submit={(values) =>
        guard(() => {
          const body = values as DecisionBody<N>;
          return run(body, idempotency.headers(body));
        })
      }
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      <RadioGroup
        name="decision"
        options={DECISION.options.map((value) => ({ value, label: t(value) }))}
        required
      />
      <TextAreaField name={noteField} hint={noteHint} rows={3} />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
