'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { requestClubSensitivity } from '@/lib/api/generated/endpoints/directory/directory';
import { RequestClubSensitivityBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Hassas kulüp bayrağı talebi (`requestClubSensitivity`, 202; WEB-010). Bayrağı yalnız platform yöneticisi koyar;
 * talep denetim kaydına yazılır ve yöneticilere bildirilir. Hassas kulüpte üyelik hiç gösterilmez, üye listesi yalnız
 * kulüp yöneticisine açıktır (03 k4). Not alanı yöneticilere görünür: başka kişinin verisi yazılmaz (ipucu).
 */
const B = RequestClubSensitivityBody.shape;
const REASONS = B.sensitive_reason.options;
const schema = z.object({
  sensitive_reason: B.sensitive_reason,
  note: blankAsUndefined(B.note),
});

export function SensitivityRequestForm({ clubId }: { clubId: string }) {
  const t = useTranslations('club.sensitivity');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [sent, setSent] = useState(false);
  const form = useApiForm(schema, { sensitive_reason: REASONS[0], note: '' });
  return (
    <SectionCard aria-labelledby="club-sensitivity-title">
      <h2 id="club-sensitivity-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {sent ? t('sent') : null}
      </p>
      <ApiForm
        id="club-sensitivity"
        form={form}
        labels={{ sensitive_reason: t('reason'), note: t('note') }}
        submit={(body) =>
          guard(async () => {
            setSent(false);
            return okData(
              await requestClubSensitivity(clubId, body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          form.reset({ sensitive_reason: REASONS[0], note: '' });
          setSent(true);
        }}
      >
        <SelectField
          name="sensitive_reason"
          options={REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
          required
        />
        <TextAreaField name="note" rows={3} hint={t('noteHint')} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
