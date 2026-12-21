'use client';

import { useTranslations } from 'next-intl';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import { buttonVariants } from '@/components/ui/button';
import { respondClubInquiry } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ClubInquiryDTO, RespondClubInquiryBody } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { answerFormSchema } from '../model';

/**
 * Talebe yanıt (`respondClubInquiry`; WEB-189): "İlgileniyoruz" yazışmayı açar, "Uygun değil" talebi kapatır (geri
 * alınmaz: onay penceresi). İkisi de isteğe bağlı mesajı taşır. Talep bu arada yanıtlandıysa ya da geri çekildiyse (409
 * `messaging.invalid_state`) `onStale` güncel hâli okutur.
 */
export function AnswerForm({
  orgId,
  inquiryId,
  company,
  onAnswered,
  onStale,
}: {
  orgId: string;
  inquiryId: string;
  /** Talebi gönderen şirketin adı. */
  company: string;
  onAnswered: (inquiry: ClubInquiryDTO) => void;
  onStale: () => void;
}) {
  const t = useTranslations('clubInquiries.answer');
  const tComposer = useTranslations('clubInquiries.composer');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(answerFormSchema, { message: '' });

  const respond = async (body: RespondClubInquiryBody) => {
    try {
      return okData(
        await respondClubInquiry(orgId, inquiryId, body, { headers: idempotency.headers(body) }),
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === 'messaging.invalid_state') onStale();
      throw error;
    }
  };

  return (
    <ApiForm
      id={`answer-${inquiryId}`}
      form={form}
      labels={{ message: t('message') }}
      errorFocus="firstField"
      submit={(values) => guard(() => respond({ decision: 'accepted', ...values }))}
      onSuccess={onAnswered}
    >
      <div className="flex min-w-0 flex-col gap-3 [&_textarea]:max-w-none [&>*:first-child]:mb-0">
        <TextAreaField
          name="message"
          rows={3}
          hint={
            <>
              <span className="block panel-govde-kucuk">{t('hint')}</span>
              <span className="block panel-govde-kucuk">{tComposer('privacy.host')}</span>
            </>
          }
        />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className={buttonVariants({ size: 'sm' })}>{t('accept')}</SubmitButton>
          <OnayPenceresi
            trigger={t('decline')}
            title={t('declineTitle')}
            body={t('declineBody', { company })}
            confirm={t('declineConfirm')}
            cancel={t('cancel')}
            run={() => {
              const values = answerFormSchema.safeParse(form.getValues());
              if (!values.success) {
                void form.trigger();
                throw new FormMessageError('clubInquiries.answer.messageInvalid');
              }
              return respond({ decision: 'declined', ...values.data });
            }}
            onDone={onAnswered}
          />
        </div>
      </div>
    </ApiForm>
  );
}
