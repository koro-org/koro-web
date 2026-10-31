'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { createContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ContactRequestCompanyDTO } from '@/lib/api/generated/model';
import { CreateContactRequestBody } from '@/lib/api/generated/zod/messaging/messaging.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Takma adlı öğrenciye iletişim talebi (`createContactRequest`; WEB-013, 03 k19): konu + mesaj; alıcı yalnız şirketin
 * takma adıyla (`anon_id`) belirtilir, kimlik istemciye hiç gelmez. Bir `contact_request` birimi harcanır ve **geri
 * verilmez** (geri çekmede de); bu yüzden form uyarıyla başlar. `Idempotency-Key` zorunlu: aynı gövdeyle yeniden
 * deneme ikinci birim harcamaz. Öğrenci 14 gün içinde yanıtlar; kabul ederse düzey 3 profil açılır. İsteğe bağlı olarak
 * şirketin yayımlanmış bir fırsat çağrısı bağlanır (`opportunity_post_id`; seçenekler sunucuda
 * `listOrgPostsManage?status=published&kind=opportunity_call`, BE-127; Go yine denetler).
 */
const B = CreateContactRequestBody.shape;
const schema = z.object({
  subject: filled(B.subject),
  message: filled(B.message),
  opportunity_post_id: blankAsUndefined(B.opportunity_post_id),
});

export type OpportunityOption = { value: string; label: string };

export function ContactRequestForm({
  orgId,
  anonId,
  opportunities = [],
}: {
  orgId: string;
  anonId: string;
  /** Şirketin yayımlanmış fırsat çağrıları (yalnız kimlik + başlık). */
  opportunities?: readonly OpportunityOption[];
}) {
  const t = useTranslations('contactRequests.form');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [sent, setSent] = useState<ContactRequestCompanyDTO>();
  const form = useApiForm(schema, { subject: '', message: '', opportunity_post_id: '' });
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
    <SectionCard aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('title')}</h3>
      <p>{t('unitWarning')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{
          subject: t('subject'),
          message: t('message'),
          opportunity_post_id: t('opportunity'),
        }}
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
        {opportunities.length > 0 ? (
          <SelectField
            name="opportunity_post_id"
            empty={t('noOpportunity')}
            options={opportunities}
            hint={t('opportunityHint')}
          />
        ) : null}
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
