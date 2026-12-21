'use client';

import { useTranslations } from 'next-intl';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { createClubInquiry } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ClubInquiryDTO } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import { INQUIRY_TOPICS, inquiryFormSchema } from '../model';

/** Talebin hedefi: etkinlik (karşı taraf düzenleyenidir) ya da etkinliksiz kurum. */
export type InquiryTarget = { event_id: string } | { host_org_id: string };

export const INQUIRY_FORM_ID = 'kulube-yaz';

/**
 * İş birliği talebi formu (`createClubInquiry`; WEB-189): ne hakkında, konu, ilk mesaj. Sınırlar göndermeden önce yazar
 * (yanıta kadar 3 mesaj, etkinlik başına tek talep, günde 20). `Idempotency-Key` gövdeye bağlı: yanıtsız kalan
 * gönderimin yinelenmesi ikinci talep açmaz. 409 `messaging.inquiry_open` → `onOpenExists` (var olan talep açılır).
 */
export function InquiryForm({
  orgId,
  target,
  onSent,
  onOpenExists,
  onCancel,
}: {
  orgId: string;
  target: InquiryTarget;
  onSent: (inquiry: ClubInquiryDTO) => void;
  /** Açık talep bulunup gösterildiyse `true`; bulunamadıysa hata formda kalır. */
  onOpenExists: () => Promise<boolean>;
  onCancel: () => void;
}) {
  const t = useTranslations('clubInquiries');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(inquiryFormSchema, { topic: '', subject: '', message: '' } as never);
  const limits = ['messages', 'event_id' in target ? 'event' : 'host', 'daily'] as const;
  return (
    <ApiForm
      id={INQUIRY_FORM_ID}
      form={form}
      labels={{ topic: t('form.topic'), subject: t('form.subject'), message: t('form.message') }}
      errorFocus="firstField"
      submit={(values) =>
        guard(async () => {
          const body = { ...target, ...values };
          try {
            return okData(
              await createClubInquiry(orgId, body, { headers: idempotency.headers(body) }),
            );
          } catch (error) {
            const exists = error instanceof ApiError && error.code === 'messaging.inquiry_open';
            if (exists && (await onOpenExists())) return null;
            throw error;
          }
        })
      }
      onSuccess={(inquiry) => {
        idempotency.reset();
        if (inquiry) onSent(inquiry);
      }}
    >
      <div className="flex min-w-0 flex-col gap-4 [&>div]:mb-0 [&_textarea]:max-w-none">
        <SelectField
          name="topic"
          required
          empty={t('form.chooseTopic')}
          options={INQUIRY_TOPICS.map((value) => ({ value, label: t(`topics.${value}`) }))}
        />
        <TextField name="subject" autoComplete="off" required />
        <TextAreaField
          name="message"
          rows={5}
          required
          hint={<span className="panel-govde-kucuk">{t('composer.privacy.company')}</span>}
        />
        <ul className={cn(ikincilClassName, 'flex list-disc flex-col gap-1 ps-5')}>
          {limits.map((key) => (
            <li key={key}>{t(`form.limits.${key}`)}</li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('form.cancel')}
          </button>
          <SubmitButton className={buttonVariants({ size: 'sm' })}>{t('form.submit')}</SubmitButton>
        </div>
      </div>
    </ApiForm>
  );
}
