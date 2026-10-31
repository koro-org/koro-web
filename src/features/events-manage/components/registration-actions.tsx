'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  cancelEventRegistration,
  decideEventRegistration,
  reissueRegistrationTicket,
} from '@/lib/api/generated/endpoints/events/events';
import type { RegistrationOrgDTO } from '@/lib/api/generated/model';
import {
  CancelEventRegistrationBody,
  DecideEventRegistrationBody,
} from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Kayda org adına eylemler (WEB-010; geçerli duruma Go karar verir, 409 `events.invalid_state`):
 * - onay modunda bekleyen kayıt: karar (onayla / reddet / bekleme listesi) + yalnız düzenleyiciye görünen not;
 * - bekleyen, bekleme listesindeki ya da onaylı kayıt: gerekçeyle iptal (onaylı koltuk bekleme listesine geçer);
 * - onaylı kayıt: bileti yenile (eski QR geçersiz; yeni bilet katılımcıya e-postayla gider, belirteç dönmez).
 * Gövdede yalnız karar/gerekçe vardır; yanıt sayfaya geri yazılmaz, sayfa sunucuda yeniden okunur.
 */
const DECISIONS = DecideEventRegistrationBody.shape.decision.options;
const decideSchema = z.object({
  decision: DecideEventRegistrationBody.shape.decision,
  decision_note: blankAsUndefined(DecideEventRegistrationBody.shape.decision_note),
});

export function RegistrationActions({
  eventId,
  registration,
  manual,
}: {
  eventId: string;
  registration: Pick<RegistrationOrgDTO, 'registration_id' | 'status'>;
  /** Etkinlik onay modunda mı (`registration_mode: manual`). */
  manual: boolean;
}) {
  const t = useTranslations('eventsManage.registration');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const [reissued, setReissued] = useState<number>();
  const id = registration.registration_id;
  const status = registration.status;
  const refresh = () => router.refresh();
  const cancellable = status === 'pending' || status === 'waitlisted' || status === 'confirmed';
  return (
    <SectionCard aria-labelledby="registration-actions-title">
      <h2 id="registration-actions-title">{t('actions')}</h2>
      {manual && status === 'pending' ? <DecideForm eventId={eventId} registrationId={id} /> : null}
      {cancellable ? (
        <ReasonAction
          id="registration-cancel"
          label={t('cancel')}
          field="cancel_reason"
          reasonLabel={t('cancelReason')}
          hint={t('cancelHint')}
          schema={CancelEventRegistrationBody.shape.cancel_reason}
          run={async (reason) => {
            const body = { cancel_reason: reason };
            return okData(
              await cancelEventRegistration(eventId, id, body, {
                headers: idempotency.headers(body),
              }),
            );
          }}
          onDone={refresh}
        />
      ) : null}
      {status === 'confirmed' ? (
        <>
          <p role="status" className="text-sm font-medium text-success">
            {reissued ? t('reissued', { version: reissued }) : null}
          </p>
          <ActionButton
            run={async () =>
              okData(
                await reissueRegistrationTicket(eventId, id, {
                  headers: idempotency.headers({ reissue: id }),
                }),
              )
            }
            confirm={t('reissueConfirm')}
            onDone={(result) => {
              idempotency.reset();
              setReissued(result.version);
            }}
          >
            {t('reissue')}
          </ActionButton>
        </>
      ) : null}
      {!cancellable ? <p>{t('noActions')}</p> : null}
    </SectionCard>
  );
}

function DecideForm({ eventId, registrationId }: { eventId: string; registrationId: string }) {
  const t = useTranslations('eventsManage.registration');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(decideSchema, { decision: 'confirmed', decision_note: '' });
  return (
    <ApiForm
      id="registration-decide"
      form={form}
      labels={{ decision: t('decision'), decision_note: t('decisionNote') }}
      submit={(body) =>
        guard(async () =>
          okData(
            await decideEventRegistration(eventId, registrationId, body, {
              headers: idempotency.headers(body),
            }),
          ),
        )
      }
      onSuccess={() => router.refresh()}
    >
      <RadioGroup
        name="decision"
        options={DECISIONS.map((value) => ({ value, label: t(`decisions.${value}`) }))}
        required
      />
      <TextAreaField name="decision_note" rows={3} hint={t('decisionNoteHint')} />
      <SubmitButton>{t('decide')}</SubmitButton>
    </ApiForm>
  );
}
