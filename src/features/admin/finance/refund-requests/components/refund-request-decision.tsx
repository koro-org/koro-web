'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { SelectField, TextAreaField, TextField } from '@/components/forms/fields';
import { SectionCard } from '@/components/ui/card';
import { trIbanSchema } from '@/features/payees/iban';
import type { ReauthKind } from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminAcceptRefundRequest,
  adminRejectRefundRequest,
  adminReviewRefundRequest,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { AcceptRefundRequestInputBody } from '@/lib/api/generated/model';
import {
  AdminAcceptRefundRequestBody,
  AdminRejectRefundRequestBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { formatMoney } from '@/lib/money';

import { useEnumLabel } from '../../../components/use-enum-label';
import { canHint } from '../../../roles';
import { WaitingNote } from '../../components/eyes';
import { StepAction } from '../../components/step-action';
import { type RefundRequestStep, refundRequestSteps } from '../../four-eyes';
import { RefundCard } from '../../refunds/components/refund-card';
import type { RefundRequestDetailView } from '../../view';

/**
 * Alıcının iade talebine finansın kararı (Q-26/Q-29, BE-132; WEB-024; 03 §5.16 `payments.refund_request.review|accept|
 * reject`, pad + fin). Dört göz: talebi açan kişi (finansçı aynı zamanda alıcı şirketin yöneticisiyse) hiçbir adımı
 * görmez, yerine kararı başkasının vereceği yazılır (`refundRequestSteps`; Go 403 `authz.four_eyes_violation`).
 *
 * - İncelemeye al: gövdesiz, onay adımıyla; alıcıya bildirilir.
 * - **Kabul** (`Idempotency-Key` zorunlu; geri alınamaz → açık onay kutusu): aynı işlemde talebin kalemi ve tutarıyla
 *   iade kaydı açılır (talep eden kabul eden olur, onayı başka bir finans yöneticisi verir). Kaynak ödeme Go'nun
 *   önerdiği ödemelerden seçilir ya da boş bırakılır (Go tutarı karşılayan en eski havaleyi seçer, yoksa 422); hedef
 *   IBAN boşsa alıcınınki (yalnız maskeli görünür), doluysa biçim + mod-97 ön denetimiyle girilir (otomatik doldurma
 *   kapalı; tam değer yalnız bu girdide ve gövdede). Tutar Go'nundur, formda yok.
 * - **Ret** (gerekçe zorunlu; geri alınamaz): gerekçe alıcıya **aynen** gösterilir ve e-postayla gider (Q-29); form
 *   bunu açık onay kutusunda söyler.
 */
const ACCEPT = AdminAcceptRefundRequestBody.shape;
const REJECT = AdminRejectRefundRequestBody.shape;
const REFUND_REASONS = ACCEPT.refund_reason.unwrap().options;

export function RefundRequestDecision({
  request: r,
  me,
  roles,
}: {
  request: RefundRequestDetailView;
  me: string;
  roles: readonly string[];
}) {
  const t = useTranslations('admin.finance.refundRequests');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const hint = refundRequestSteps(r, me);
  const canDecide = canHint(roles, 'refundRequestDecide');
  const done = (step: RefundRequestStep) => {
    setNotice(t(`results.${step}`));
    router.refresh();
  };
  return (
    <SectionCard aria-labelledby="refund-request-decision-title">
      <h2 id="refund-request-decision-title">{t('decisionTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {canDecide ? <WaitingNote waiting={hint.waiting} /> : null}
      {canDecide && hint.steps.length === 0 && !hint.waiting ? <p>{t('decided')}</p> : null}
      {canDecide && hint.steps.length > 0 ? (
        <div className="flex flex-col gap-4">
          {hint.steps.map((step) => (
            <div key={step}>
              {step === 'accept' ? <p className="mb-2 text-sm">{t('acceptEffect')}</p> : null}
              <DecisionStep step={step} request={r} onDone={() => done(step)} />
            </div>
          ))}
        </div>
      ) : null}
    </SectionCard>
  );
}

function DecisionStep({
  step,
  request: r,
  onDone,
}: {
  step: RefundRequestStep;
  request: RefundRequestDetailView;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.refundRequests.steps');
  const tc = useTranslations('admin.finance.common');
  const label = useEnumLabel();
  const id = `refund-request-${r.refund_request_id}-${step}`;
  const amount = formatMoney(r.amount, r.currency);
  switch (step) {
    case 'review':
      return (
        <div>
          <ActionButton
            run={async () => okData(await adminReviewRefundRequest(r.refund_request_id))}
            confirm={t('reviewQuestion')}
            onDone={onDone}
          >
            {t('review')}
          </ActionButton>
        </div>
      );
    case 'accept':
      return (
        <StepAction
          id={id}
          label={t('accept')}
          intro={t('acceptIntro', { amount, iban: r.target_iban_masked ?? '' })}
          warning={{ text: t('acceptWarning'), ack: tc('ack') }}
          schema={z.object({
            payment_id: blankAsUndefined(ACCEPT.payment_id),
            target_iban: blankAsUndefined(trIbanSchema(ACCEPT.target_iban.unwrap()).optional()),
            refund_reason: blankAsUndefined(ACCEPT.refund_reason),
            note: blankAsUndefined(ACCEPT.note),
          })}
          defaults={{ payment_id: '', target_iban: '', refund_reason: '', note: '' }}
          labels={{
            payment_id: t('payment'),
            target_iban: t('iban'),
            refund_reason: t('refundReason'),
            note: t('note'),
          }}
          run={async (values, keyFor) => {
            const body: AcceptRefundRequestInputBody = {
              ...(values.payment_id ? { payment_id: values.payment_id } : {}),
              ...(values.target_iban ? { target_iban: values.target_iban } : {}),
              ...(values.refund_reason ? { refund_reason: values.refund_reason } : {}),
              ...(values.note ? { note: values.note } : {}),
            };
            return okData(
              await adminAcceptRefundRequest(r.refund_request_id, body, { headers: keyFor(body) }),
            );
          }}
          onDone={onDone}
        >
          <SelectField
            name="payment_id"
            empty={t('paymentAuto')}
            options={r.payments.map((p) => ({
              value: p.payment_id,
              label: t('paymentOption', {
                id: p.payment_id.slice(0, 8),
                amount: formatMoney(p.available_amount, r.currency),
              }),
            }))}
          />
          <TextField
            name="target_iban"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('ibanHint')}
          />
          <SelectField
            name="refund_reason"
            empty={t('refundReasonAuto', {
              reason: label('refundRequests.reasons', r.reason),
            })}
            options={REFUND_REASONS.map((value) => ({
              value,
              label: label('admin.finance.refunds.reasons', value),
            }))}
          />
          <TextAreaField name="note" hint={t('noteHint')} rows={2} />
        </StepAction>
      );
    case 'reject':
      return (
        <StepAction
          id={id}
          label={t('reject')}
          warning={{ text: t('rejectWarning'), ack: t('rejectAck') }}
          schema={z.object({ reason: REJECT.reason })}
          defaults={{ reason: '' }}
          labels={{ reason: t('rejectReason') }}
          run={async (body, keyFor) =>
            okData(
              await adminRejectRefundRequest(r.refund_request_id, body, { headers: keyFor(body) }),
            )
          }
          onDone={onDone}
        >
          <TextAreaField name="reason" hint={t('rejectHint')} rows={3} required />
        </StepAction>
      );
  }
}

/**
 * Kabulün açtığı iade (WEB-017'nin `RefundCard`'ı: hedef IBAN maskeli + gerekçeli gösterme, dört göz adımları). Talebi
 * kabul eden iadenin talep edenidir: onayı başka bir finans yöneticisi verir.
 */
export function AcceptedRefund({
  refund,
  me,
  roles,
  reauth,
}: {
  refund: NonNullable<RefundRequestDetailView['refund']>;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const tRefunds = useTranslations('admin.finance.refunds');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <RefundCard
        refund={refund}
        me={me}
        roles={roles}
        reauth={reauth}
        onDone={(step) => {
          setNotice(tRefunds(`results.${step}`));
          router.refresh();
        }}
      />
    </>
  );
}
