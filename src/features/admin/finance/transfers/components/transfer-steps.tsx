'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { TextAreaField, TextField } from '@/components/forms/fields';
import { trIbanSchema } from '@/features/payees/iban';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminApproveIncomingTransferReturn,
  adminCreateReceivableCollection,
  adminIgnoreIncomingTransfer,
  adminMarkIncomingTransferReturned,
  adminMatchIncomingTransfer,
  adminRequestIncomingTransferReturn,
} from '@/lib/api/generated/endpoints/payments/payments';
import type { MatchResultDTO } from '@/lib/api/generated/model';
import {
  AdminApproveIncomingTransferReturnBody,
  AdminCreateReceivableCollectionBody,
  AdminIgnoreIncomingTransferBody,
  AdminMarkIncomingTransferReturnedBody,
  AdminMatchIncomingTransferBody,
  AdminRequestIncomingTransferReturnBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../../components/use-enum-label';
import { canHint } from '../../../roles';
import { WaitingNote } from '../../components/eyes';
import {
  RECEIPT_DEFAULTS,
  ReceiptFields,
  receiptShape,
  useReceiptLabels,
  withReceipt,
} from '../../components/receipt';
import { StepAction } from '../../components/step-action';
import { type TransferStep, transferSteps } from '../../four-eyes';
import type { TransferDetailView } from '../../view';

/**
 * Gelen havalenin adımları (03 §5.16, §6.1 k27/k28; BE-041/068/081; WEB-017; yalnız fin):
 *
 * - **Eşleştirme** (Idempotency-Key): öneri (Go'nun `match_confidence`'ı) yalnız gösterimdir; finans yöneticisi
 *   siparişi seçer ve **referans kodunu kendisi yazar** (`expected_order_no`, Go denetler: 422
 *   `payments.order_reference_mismatch`). Tek işlemde ödeme yakalanır, defter kaydı yazılır; geri alınamaz (açık onay
 *   kutusu). Siparişin beklediğinden fazlası fazla ödeme iadesi talebi açar (dört göz); hedef IBAN boşsa göndericinin.
 * - Yok sayma (gerekçe), alacak tahsilatına ayırma (ödenmiş kalemin alacaklıdan alacağı; başka bir fin onaylar).
 * - **Göndericiye iade** (06 H-56, 3 adım, R): fin A ister (gerekçe, hedef IBAN boşsa göndericinin) → **başka bir**
 *   fin B onaylar ya da reddeder (onay hedef IBAN'ı dondurur) → EFT sonrası herhangi bir fin dekont + banka
 *   referansıyla kaydeder. Onay ve EFT kaydı geri alınamaz.
 */
const MATCH = AdminMatchIncomingTransferBody.shape;
const IGNORE = AdminIgnoreIncomingTransferBody.shape;
const COLLECT = AdminCreateReceivableCollectionBody.shape;
const REQUEST = AdminRequestIncomingTransferReturnBody.shape;
const DECIDE = AdminApproveIncomingTransferReturnBody.shape;
const RETURNED = AdminMarkIncomingTransferReturnedBody.shape;

const F = ADMIN_PATHS.finance;

export function TransferSteps({
  transfer: tr,
  me,
  roles,
  reauth,
}: {
  transfer: TransferDetailView;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.transfers');
  const router = useRouter();
  const [notice, setNotice] = useState<ReactNode>();
  if (!canHint(roles, 'transferManage')) return null;
  const hint = transferSteps(tr, me);
  const done = (message: ReactNode) => {
    setNotice(message);
    router.refresh();
  };
  return (
    <section aria-labelledby="transfer-steps-title">
      <h2 id="transfer-steps-title">{t('stepsTitle')}</h2>
      <p role="status">{notice}</p>
      <WaitingNote waiting={hint.waiting} />
      {hint.steps.length === 0 && !hint.waiting ? <p>{t('noSteps')}</p> : null}
      {hint.steps.includes('match') ? (
        <MatchActions transfer={tr} onDone={(result) => done(<MatchNotice result={result} />)} />
      ) : null}
      {hint.steps
        .filter((step) => step !== 'match')
        .map((step) => (
          <TransferStepAction
            key={step}
            step={step}
            transfer={tr}
            reauth={reauth}
            onDone={() => done(t(`results.${step}`))}
          />
        ))}
    </section>
  );
}

const matchSchema = z.object({
  order_id: MATCH.order_id,
  expected_order_no: filled(MATCH.expected_order_no),
  refund_iban: blankAsUndefined(trIbanSchema(MATCH.refund_iban.unwrap()).optional()),
});

/** Önerilen her sipariş için bir eşleştirme adımı + öneride olmayan sipariş için kimlikle eşleştirme. */
function MatchActions({
  transfer: tr,
  onDone,
}: {
  transfer: TransferDetailView;
  onDone: (result: MatchResultDTO) => void;
}) {
  const t = useTranslations('admin.finance.transfers.match');
  return (
    <>
      {tr.suggestions.map((s) => (
        <MatchAction
          key={s.order_id}
          id={`match-${s.order_id}`}
          label={t('withSuggestion', { orderNo: s.order_no })}
          transferId={tr.transfer_id}
          orderId={s.order_id}
          onDone={onDone}
        />
      ))}
      <MatchAction
        id="match-other"
        label={t('other')}
        transferId={tr.transfer_id}
        onDone={onDone}
      />
    </>
  );
}

function MatchAction({
  id,
  label,
  transferId,
  orderId,
  onDone,
}: {
  id: string;
  label: string;
  transferId: string;
  orderId?: string;
  onDone: (result: MatchResultDTO) => void;
}) {
  const t = useTranslations('admin.finance.transfers.match');
  const tc = useTranslations('admin.finance.common');
  return (
    <StepAction
      id={id}
      label={label}
      submitLabel={t('submit')}
      intro={t('intro')}
      warning={{ text: t('warning'), ack: tc('ack') }}
      schema={matchSchema}
      defaults={{ order_id: orderId ?? '', expected_order_no: '', refund_iban: '' }}
      labels={{
        ...(orderId ? {} : { order_id: t('orderId') }),
        expected_order_no: t('orderNo'),
        refund_iban: t('refundIban'),
      }}
      run={async (values, keyFor) => {
        const body = {
          order_id: values.order_id,
          expected_order_no: values.expected_order_no,
          ...(values.refund_iban ? { refund_iban: values.refund_iban } : {}),
        };
        return okData(
          await adminMatchIncomingTransfer(transferId, body, { headers: keyFor(body) }),
        );
      }}
      onDone={onDone}
    >
      {orderId ? null : (
        <TextField
          name="order_id"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          hint={t('orderIdHint')}
          required
        />
      )}
      <TextField
        name="expected_order_no"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        hint={t('orderNoHint')}
        required
      />
      <TextField
        name="refund_iban"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        hint={t('refundIbanHint')}
      />
    </StepAction>
  );
}

function MatchNotice({ result }: { result: MatchResultDTO }) {
  const t = useTranslations('admin.finance.transfers.match');
  const label = useEnumLabel();
  return (
    <>
      {t('done', {
        applied: formatMoney(result.applied_amount),
        orderNo: result.order.order_no,
        status: label('purchases.orderStatuses', result.order.status),
      })}{' '}
      <Link href={F.order(result.order.order_id)}>{t('orderLink')}</Link>
      {result.overpayment_refund_id ? (
        <>
          {' '}
          {t('overpayment')} <Link href={F.refunds}>{t('refundsLink')}</Link>
        </>
      ) : null}
    </>
  );
}

function TransferStepAction({
  step,
  transfer: tr,
  reauth,
  onDone,
}: {
  step: Exclude<TransferStep, 'match'>;
  transfer: TransferDetailView;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.transfers.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const receiptLabels = useReceiptLabels();
  const id = `transfer-${step}`;
  const amount = formatMoney(tr.amount, tr.currency);
  switch (step) {
    case 'ignore':
      return (
        <StepAction
          id={id}
          label={t('ignore')}
          schema={z.object({ ignore_reason: IGNORE.ignore_reason })}
          defaults={{ ignore_reason: '' }}
          labels={{ ignore_reason: t('reason') }}
          run={async (body, keyFor) =>
            okData(
              await adminIgnoreIncomingTransfer(tr.transfer_id, body, { headers: keyFor(body) }),
            )
          }
          onDone={onDone}
        >
          <TextAreaField name="ignore_reason" hint={tc('reasonHint')} rows={3} required />
        </StepAction>
      );
    case 'collect':
      return (
        <StepAction
          id={id}
          label={t('collect')}
          intro={t('collectIntro')}
          schema={z.object({ order_line_id: COLLECT.order_line_id })}
          defaults={{ order_line_id: '' }}
          labels={{ order_line_id: t('lineId') }}
          run={async ({ order_line_id }, keyFor) => {
            const body = { incoming_transfer_id: tr.transfer_id, order_line_id };
            return okData(await adminCreateReceivableCollection(body, { headers: keyFor(body) }));
          }}
          onDone={onDone}
        >
          <TextField
            name="order_line_id"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('lineIdHint')}
            required
          />
        </StepAction>
      );
    case 'requestReturn':
      return (
        <StepAction
          id={id}
          label={t('requestReturn')}
          intro={t('requestReturnIntro', { amount, iban: tr.sender_iban_masked ?? '' })}
          schema={z.object({
            return_reason: REQUEST.return_reason,
            target_iban: blankAsUndefined(trIbanSchema(REQUEST.target_iban.unwrap()).optional()),
            reauth: reauthSchema(REQUEST.reauth, reauth),
          })}
          defaults={{ return_reason: '', target_iban: '', reauth: EMPTY_REAUTH }}
          labels={{ return_reason: t('reason'), target_iban: t('targetIban'), ...reauthLabels }}
          // Gövdede tam IBAN olabilir ve anahtar isteğe bağlı: Idempotency-Key gönderilmez (çifti Go'nun durum
          // makinesi reddeder: 409).
          run={async ({ return_reason, target_iban, reauth: proof }) =>
            okData(
              await adminRequestIncomingTransferReturn(tr.transfer_id, {
                return_reason,
                reauth: proof,
                ...(target_iban ? { target_iban } : {}),
              }),
            )
          }
          onDone={onDone}
        >
          <TextAreaField name="return_reason" hint={tc('reasonHint')} rows={3} required />
          <TextField
            name="target_iban"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            hint={t('targetIbanHint')}
          />
          <ReauthField kind={reauth} />
        </StepAction>
      );
    case 'approveReturn':
    case 'rejectReturn': {
      const approve = step === 'approveReturn';
      return (
        <StepAction
          id={id}
          label={t(step)}
          intro={
            approve
              ? t('approveReturnIntro', { amount, iban: tr.return?.target_iban_masked ?? '' })
              : undefined
          }
          warning={approve ? { text: t('approveReturnWarning'), ack: tc('ack') } : undefined}
          schema={z.object({ reauth: reauthSchema(DECIDE.reauth, reauth) })}
          defaults={{ reauth: EMPTY_REAUTH }}
          labels={reauthLabels}
          run={async ({ reauth: proof }, keyFor) => {
            const body = {
              decision: approve ? ('approved' as const) : ('rejected' as const),
              reauth: proof,
            };
            return okData(
              await adminApproveIncomingTransferReturn(tr.transfer_id, body, {
                headers: keyFor(body),
              }),
            );
          }}
          onDone={onDone}
        >
          <ReauthField kind={reauth} />
        </StepAction>
      );
    }
    case 'markReturned':
      return (
        <StepAction
          id={id}
          label={t('markReturned')}
          intro={t('markReturnedIntro', { amount, iban: tr.return?.target_iban_masked ?? '' })}
          warning={{ text: t('markReturnedWarning'), ack: tc('ack') }}
          schema={z.object({
            ...receiptShape('refund_receipt', RETURNED.bank_reference),
            reauth: reauthSchema(RETURNED.reauth, reauth),
          })}
          defaults={{ ...RECEIPT_DEFAULTS, reauth: EMPTY_REAUTH }}
          labels={{ ...receiptLabels, ...reauthLabels }}
          run={({ receipt, bank_reference, reauth: proof }, keyFor) =>
            withReceipt(receipt, 'refund_receipt', async (fileId) => {
              const body = { bank_reference, receipt_file_id: fileId, reauth: proof };
              return okData(
                await adminMarkIncomingTransferReturned(tr.transfer_id, body, {
                  headers: keyFor(body),
                }),
              );
            })
          }
          onDone={onDone}
        >
          <ReceiptFields purpose="refund_receipt" />
          <ReauthField kind={reauth} />
        </StepAction>
      );
  }
}
