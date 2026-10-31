'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { TextAreaField, TextField } from '@/components/forms/fields';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { fromZonedInput } from '@/features/events-manage/datetime';
import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminApprovePayout,
  adminCancelPayout,
  adminMarkPayoutFailed,
  adminMarkPayoutPaid,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import {
  AdminApprovePayoutBody,
  AdminCancelPayoutBody,
  AdminMarkPayoutFailedBody,
  AdminMarkPayoutPaidBody,
} from '@/lib/api/generated/zod/ledger/ledger.zod';
import { okData } from '@/lib/api/http';
import { formatMoney } from '@/lib/money';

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
import { type PayoutStep, payoutSteps } from '../../four-eyes';
import { paidBeforeApproval } from '../../model';
import type { PayoutAdminView } from '../../view';

/**
 * Hakediş ödemesinin adımları (03 §5.17, §6.1; BE-044/092; WEB-017): oluşturan fin A → **başka bir** fin B onayı (R;
 * dondurulan hesap hâlâ alacaklının onaylı hesabı olmalı, 409 `ledger.bank_account_changed`) → EFT bankada yapılır →
 * herhangi bir fin dekont + banka referansıyla `paid` kaydeder (defter, kalemler, `payout.paid` aynı işlemde). Onay ve
 * EFT kaydı geri alınamaz: açık onay kutusu arkasında. **Erken EFT uyarısı:** girilen çıkış zamanı onaydan önceyse
 * (dört göz tamamlanmadan para gönderilmiş) form gönderimden önce uyarır; Go kaydı kabul eder, denetim kaydına işaretler
 * ve bütün finans + platform yöneticilerine güvenlik bildirimi gönderir.
 */
const APPROVE = AdminApprovePayoutBody.shape;
const CANCEL = AdminCancelPayoutBody.shape;
const FAIL = AdminMarkPayoutFailedBody.shape;
const PAID = AdminMarkPayoutPaidBody.shape;
const TZ = DEFAULT_EVENT_TIMEZONE;

export function PayoutSteps({
  payout: p,
  me,
  roles,
  reauth,
}: {
  payout: PayoutAdminView;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.payouts');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  if (!canHint(roles, 'payoutManage')) return null;
  const hint = payoutSteps(p, me);
  return (
    <SectionCard aria-labelledby={`payout-${p.payout_id}-steps`}>
      <h2 id={`payout-${p.payout_id}-steps`}>{t('stepsTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <WaitingNote waiting={hint.waiting} />
      {hint.steps.length === 0 && !hint.waiting ? <p>{t('noSteps')}</p> : null}
      {hint.steps.map((step) => (
        <PayoutStepAction
          key={step}
          step={step}
          payout={p}
          reauth={reauth}
          onDone={() => {
            setNotice(t(`results.${step}`));
            router.refresh();
          }}
        />
      ))}
    </SectionCard>
  );
}

function PayoutStepAction({
  step,
  payout: p,
  reauth,
  onDone,
}: {
  step: PayoutStep;
  payout: PayoutAdminView;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.payouts.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const receiptLabels = useReceiptLabels();
  const id = `payout-${p.payout_id}-${step}`;
  const target = {
    amount: formatMoney(p.amount, p.currency),
    holder: p.holder_snapshot,
    iban: p.iban_masked,
  };
  switch (step) {
    case 'approve':
      return (
        <StepAction
          id={id}
          label={t('approve')}
          intro={t('approveIntro', target)}
          warning={{ text: t('approveWarning'), ack: tc('ack') }}
          schema={z.object({ reauth: reauthSchema(APPROVE.reauth, reauth) })}
          defaults={{ reauth: EMPTY_REAUTH }}
          labels={reauthLabels}
          run={async (body, keyFor) =>
            okData(await adminApprovePayout(p.payout_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <ReauthField kind={reauth} />
        </StepAction>
      );
    case 'cancel':
      return (
        <StepAction
          id={id}
          label={t('cancel')}
          schema={z.object({ cancel_reason: CANCEL.cancel_reason })}
          defaults={{ cancel_reason: '' }}
          labels={{ cancel_reason: t('reason') }}
          run={async (body, keyFor) =>
            okData(await adminCancelPayout(p.payout_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="cancel_reason" hint={tc('reasonHint')} rows={3} required />
        </StepAction>
      );
    case 'markFailed':
      return (
        <StepAction
          id={id}
          label={t('markFailed')}
          intro={t('markFailedIntro')}
          schema={z.object({ failure_reason: FAIL.failure_reason })}
          defaults={{ failure_reason: '' }}
          labels={{ failure_reason: t('reason') }}
          run={async (body, keyFor) =>
            okData(await adminMarkPayoutFailed(p.payout_id, body, { headers: keyFor(body) }))
          }
          onDone={onDone}
        >
          <TextAreaField name="failure_reason" hint={tc('reasonHint')} rows={3} required />
        </StepAction>
      );
    case 'markPaid':
      return (
        <StepAction
          id={id}
          label={t('markPaid')}
          intro={t('markPaidIntro', target)}
          warning={{ text: t('markPaidWarning'), ack: tc('ack') }}
          schema={z.object({
            ...receiptShape('payout_receipt', PAID.bank_reference),
            paid_at: zonedTime(TZ, false),
          })}
          defaults={{ ...RECEIPT_DEFAULTS, paid_at: '' }}
          labels={{ ...receiptLabels, paid_at: t('paidAt') }}
          run={({ receipt, bank_reference, paid_at }, keyFor) =>
            withReceipt(receipt, 'payout_receipt', async (fileId) => {
              const body = {
                bank_reference,
                receipt_file_id: fileId,
                ...(paid_at ? { paid_at } : {}),
              };
              return okData(
                await adminMarkPayoutPaid(p.payout_id, body, { headers: keyFor(body) }),
              );
            })
          }
          onDone={onDone}
        >
          <ReceiptFields purpose="payout_receipt" />
          <TextField name="paid_at" type="datetime-local" hint={t('paidAtHint')} />
          <EarlyEftWarning approvedAt={p.approved_at} />
        </StepAction>
      );
  }
}

/** Girilen çıkış zamanı onaydan önceyse uyarı (BE-092); boş = şimdi (onaydan sonra). */
function EarlyEftWarning({ approvedAt }: { approvedAt?: string }) {
  const t = useTranslations('admin.finance.payouts.steps');
  const paidAt = useWatch({ name: 'paid_at' }) as string | undefined;
  const iso = paidAt ? fromZonedInput(paidAt, TZ) : undefined;
  return paidBeforeApproval(iso, approvedAt) ? (
    <Notice role="alert" variant="destructive" className="mb-3">
      {t('earlyEft')}
    </Notice>
  ) : null;
}
