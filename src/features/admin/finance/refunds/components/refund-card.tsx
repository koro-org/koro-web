'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { TextAreaField } from '@/components/forms/fields';
import { DescriptionList } from '@/components/ui/description-list';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { evidenceDisplay } from '@/features/files/evidence';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link } from '@/i18n/navigation';
import {
  adminApproveRefund,
  adminCancelRefund,
  adminCompleteRefund,
  adminMarkRefundFailed,
  adminRejectRefund,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { CompletedRefundDTO, RefundDTO } from '@/lib/api/generated/model';
import {
  AdminApproveRefundBody,
  AdminCancelRefundBody,
  AdminCompleteRefundBody,
  AdminMarkRefundFailedBody,
  AdminRejectRefundBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { useEnumLabel } from '../../../components/use-enum-label';
import { canHint } from '../../../roles';
import { ReplaceRefundReceipt } from '../../components/evidence-replace';
import { Eye, Field, WaitingNote } from '../../components/eyes';
import { IbanReveal } from '../../components/iban-reveal';
import {
  RECEIPT_DEFAULTS,
  ReceiptFields,
  receiptShape,
  useReceiptLabels,
  withReceipt,
} from '../../components/receipt';
import { StepAction } from '../../components/step-action';
import { type RefundStep, refundSteps } from '../../four-eyes';
import type { RefundView } from '../../view';

/**
 * İade satırı (03 §5.16, §6.1; BE-043/068; WEB-017). Tutar ve hedef IBAN (maskeli) Go'nun; EFT'yi yazacak yönetici tam
 * numarayı gerekçeyle görür (`IbanReveal`, Q-27; her gösterme denetimde). Dört göz adımları:
 * talep (`requested`, fin/pad A) → **başka bir** fin onayı (R; onay hedef IBAN'ı kapsar) → EFT bankada yapılır →
 * herhangi bir fin dekont + banka referansıyla kaydeder (`completed`, son durum). Talep eden yalnız geri çeker;
 * onaylı iadeyi tamamlanmadan iptal etmek ya da başarısız kapatmak talep edenden farklı bir fin + R + gerekçe ister.
 * Onay, EFT kaydı, iptal ve başarısız kapatma geri alınamaz: açık onay kutusu arkasındadır. Tamamlanmış iadenin dekontu
 * reddedilmiş ya da taranmamışsa durumu; reddedilmişse fin'e yeniden yükleme (BE-154b; dekontun indirme ucu yok).
 */
const F = ADMIN_PATHS.finance;

export type RefundResult = RefundDTO | CompletedRefundDTO;

export function RefundCard({
  refund: r,
  me,
  roles,
  reauth,
  onDone,
}: {
  refund: RefundView;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
  onDone: (step: RefundStep, result: RefundResult) => void;
}) {
  const t = useTranslations('admin.finance.refunds');
  const label = useEnumLabel();
  const hint = refundSteps(r, me);
  const canManage = canHint(roles, 'refundManage');
  const titleId = `refund-${r.refund_id}`;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>
        {formatMoney(r.amount, r.currency)} · {label('admin.finance.refunds.statuses', r.status)}
      </h3>
      <p>{t(`explain.${r.status}`)}</p>
      <DescriptionList>
        <dt>{t('fields.reason')}</dt>
        <dd>
          {label('admin.finance.refunds.reasons', r.reason)}
          {r.reason_note ? (
            <>
              {' · '}
              <q>{r.reason_note}</q>
            </>
          ) : null}
        </dd>
        <Field
          label={t('fields.target')}
          value={
            r.target_iban_masked ? (
              <>
                {r.target_iban_masked}
                <IbanReveal target={{ kind: 'refund', id: r.refund_id }} roles={roles} />
              </>
            ) : undefined
          }
        />
        <Field
          label={t('fields.method')}
          value={label('admin.finance.refunds.methods', r.method)}
        />
        <dt>{t('fields.order')}</dt>
        <dd>
          <Link href={F.order(r.order_id)}>{t('fields.orderLink')}</Link>
          {' · '}
          <Link href={F.payment(r.payment_id)}>{t('fields.paymentLink')}</Link>
        </dd>
        <Field
          label={t('fields.line')}
          value={r.order_line_id ? <code>{r.order_line_id}</code> : undefined}
        />
        <Eye label={t('fields.requested')} by={r.requested_by} at={r.requested_at} me={me} />
        <Eye label={t('fields.approved')} by={r.approved_by} at={r.approved_at} me={me} />
        <Eye label={t('fields.rejected')} by={r.rejected_by} at={r.rejected_at} me={me} />
        <Field label={t('fields.rejectionReason')} value={r.rejection_reason} />
        <Field
          label={t('fields.completed')}
          value={r.completed_at ? <DateTime iso={r.completed_at} /> : undefined}
        />
        <Field label={t('fields.bankReference')} value={r.bank_reference} />
        <Field
          label={t('fields.receipt')}
          value={
            r.status === 'completed' && evidenceDisplay(r.receipt_file_state) !== 'download' ? (
              <EvidenceFile
                purpose="refund_receipt"
                state={r.receipt_file_state}
                download={null}
                replace={canManage ? <ReplaceRefundReceipt refundId={r.refund_id} /> : undefined}
              />
            ) : undefined
          }
        />
        <Eye label={t('fields.closed')} by={r.closed_by} at={r.closed_at} me={me} />
        <Field label={t('fields.cancelReason')} value={r.cancel_reason} />
        <Field label={t('fields.failureReason')} value={r.failure_reason} />
      </DescriptionList>
      {canManage ? <WaitingNote waiting={hint.waiting} /> : null}
      {canManage
        ? hint.steps.map((step) => (
            <RefundStepAction
              key={step}
              step={step}
              refund={r}
              reauth={reauth}
              onDone={(result) => onDone(step, result)}
            />
          ))
        : null}
    </article>
  );
}

const APPROVE = AdminApproveRefundBody.shape;
const REJECT = AdminRejectRefundBody.shape;
const COMPLETE = AdminCompleteRefundBody.shape;
const CANCEL = AdminCancelRefundBody.shape;
const FAIL = AdminMarkRefundFailedBody.shape;

function RefundStepAction({
  step,
  refund: r,
  reauth,
  onDone,
}: {
  step: RefundStep;
  refund: RefundView;
  reauth: ReauthKind;
  onDone: (result: RefundResult) => void;
}) {
  const t = useTranslations('admin.finance.refunds.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const receiptLabels = useReceiptLabels();
  const id = `refund-${r.refund_id}-${step}`;
  const amount = formatMoney(r.amount, r.currency);
  switch (step) {
    case 'approve':
      return (
        <StepAction
          id={id}
          label={t('approve')}
          intro={t('approveIntro', { amount, iban: r.target_iban_masked ?? '' })}
          warning={{ text: t('approveWarning'), ack: tc('ack') }}
          schema={z.object({ reauth: reauthSchema(APPROVE.reauth, reauth) })}
          defaults={{ reauth: EMPTY_REAUTH }}
          labels={reauthLabels}
          run={async (body, keyFor) =>
            okData(await adminApproveRefund(r.refund_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <ReauthField kind={reauth} />
        </StepAction>
      );
    case 'reject':
    case 'withdraw':
      return (
        <StepAction
          id={id}
          label={t(step)}
          schema={z.object({ note: REJECT.note })}
          defaults={{ note: '' }}
          labels={{ note: t('note') }}
          run={async (body, keyFor) =>
            okData(await adminRejectRefund(r.refund_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="note" hint={tc('reasonHint')} rows={3} required />
        </StepAction>
      );
    case 'complete':
      return (
        <StepAction
          id={id}
          label={t('complete')}
          intro={t('completeIntro', { amount, iban: r.target_iban_masked ?? '' })}
          warning={{ text: t('completeWarning'), ack: tc('ack') }}
          schema={z.object(receiptShape('refund_receipt', COMPLETE.bank_reference))}
          defaults={RECEIPT_DEFAULTS}
          labels={receiptLabels}
          run={({ receipt, bank_reference }, keyFor) =>
            withReceipt(receipt, 'refund_receipt', async (fileId) => {
              const body = { bank_reference, receipt_file_id: fileId };
              return okData(
                await adminCompleteRefund(r.refund_id, body, { headers: keyFor(body) }),
              );
            })
          }
          onDone={onDone}
        >
          <ReceiptFields purpose="refund_receipt" />
        </StepAction>
      );
    case 'cancel':
      return (
        <StepAction
          id={id}
          label={t('cancel')}
          warning={{ text: t('cancelWarning'), ack: tc('ack') }}
          schema={z.object({
            cancel_reason: CANCEL.cancel_reason,
            reauth: reauthSchema(CANCEL.reauth, reauth),
          })}
          defaults={{ cancel_reason: '', reauth: EMPTY_REAUTH }}
          labels={{ cancel_reason: t('reason'), ...reauthLabels }}
          run={async (body, keyFor) =>
            okData(await adminCancelRefund(r.refund_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="cancel_reason" hint={tc('reasonHint')} rows={3} required />
          <ReauthField kind={reauth} />
        </StepAction>
      );
    case 'markFailed':
      return (
        <StepAction
          id={id}
          label={t('markFailed')}
          destructive
          warning={{ text: t('markFailedWarning'), ack: tc('ack') }}
          schema={z.object({
            failure_reason: FAIL.failure_reason,
            reauth: reauthSchema(FAIL.reauth, reauth),
          })}
          defaults={{ failure_reason: '', reauth: EMPTY_REAUTH }}
          labels={{ failure_reason: t('reason'), ...reauthLabels }}
          run={async (body, keyFor) =>
            okData(await adminMarkRefundFailed(r.refund_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="failure_reason" hint={tc('reasonHint')} rows={3} required />
          <ReauthField kind={reauth} />
        </StepAction>
      );
  }
}
