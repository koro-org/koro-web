'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Link } from '@/i18n/navigation';
import { createContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ContactRequestCompanyDTO } from '@/lib/api/generated/model';
import { CreateContactRequestBody } from '@/lib/api/generated/zod/messaging/messaging.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Takma adlı öğrenciye iletişim talebi (`createContactRequest`; WEB-013, 03 k19): konu + mesaj; alıcı yalnız şirketin
 * takma adıyla (`anon_id`) belirtilir, kimlik istemciye hiç gelmez. Bir `contact_request` birimi harcanır ve **geri
 * verilmez** (geri çekmede de); bu yüzden form uyarıyla başlar. `Idempotency-Key` zorunlu: aynı gövdeyle yeniden
 * deneme ikinci birim harcamaz. Öğrenci 14 gün içinde yanıtlar; kabul ederse düzey 3 profil açılır.
 */
const B = CreateContactRequestBody.shape;
const schema = z.object({ subject: filled(B.subject), message: filled(B.message) });

export function ContactRequestForm({ orgId, anonId }: { orgId: string; anonId: string }) {
  const t = useTranslations('contactRequests.form');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [sent, setSent] = useState<ContactRequestCompanyDTO>();
  const form = useApiForm(schema, { subject: '', message: '' });
  if (sent) {
    return (
      <ResultPanel title={t('sentTitle')}>
        <p>{t('sentBody')}</p>
        <p>
          <Link href={orgPanelPaths('company', orgId).company.contactRequest(sent.request_id)}>
            {t('sentLink')}
          </Link>
        </p>
      </ResultPanel>
    );
  }
  const id = `contact-${anonId}`;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('title')}</h3>
      <p>{t('unitWarning')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ subject: t('subject'), message: t('message') }}
        submit={(values) =>
          guard(async () => {
            const body = { anon_id: anonId, ...values };
            return okData(
              await createContactRequest(orgId, body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={(request) => {
          idempotency.reset();
          setSent(request);
        }}
      >
        <TextField name="subject" autoComplete="off" required />
        <TextAreaField name="message" rows={6} hint={t('messageHint')} required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
