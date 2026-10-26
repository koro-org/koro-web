'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { SelectField, TextAreaField, TextField } from '@/components/forms/fields';
import { trIbanSchema } from '@/features/payees/iban';
import { adminCreateRefund } from '@/lib/api/generated/endpoints/payments/payments';
import type { RefundDTO } from '@/lib/api/generated/model';
import { AdminCreateRefundBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { formatMoney, moneyInputSchema, moneyInputValue } from '@/lib/money';

import { useEnumLabel } from '../../../components/use-enum-label';
import { StepForm } from '../../components/step-action';

/**
 * İade talebi (`adminCreateRefund`; 03 §5.16 `payments.refund.create` fin/pad; WEB-017). Para bir havale ödemesinden
 * geri döner: ödenmiş siparişin kalemi (kalem zorunlu), fazla ödeme ya da ödenmeden iptal/süresi dolmuş siparişin
 * parası (kalemsiz). Talep `requested` açılır, **başka bir** finans yöneticisi onaylar (dört göz).
 *
 * - Tutar TL girdisinden kuruşa basamak işlemiyle (`moneyInputSchema`); başlangıç değeri Go'nun "iade bekleyen" tutarı
 *   (`moneyInputValue`), istemci hesaplamaz; sınırı Go denetler (422 `orders.refund_exceeds_paid`).
 * - Hedef IBAN zorunlu (alıcının hesabı): biçim + mod-97 ön denetimi, otomatik doldurma kapalı; tam değer yalnız bu
 *   formun girdisinde ve isteğin gövdesinde. Uç `Idempotency-Key` ister: anahtar tutucusu gövdenin kopyasını yalnız bu
 *   bileşenin belleğinde tutar, başarıda sıfırlanır.
 */
const B = AdminCreateRefundBody.shape;
const REASONS = B.reason.options;
const NO_LINE = '';

export type FundingChoice = { payment_id: string; available_amount?: number };

export function CreateRefundForm({
  id,
  payments,
  currency,
  lines,
  fixedLineId,
  amount,
  reason,
  onDone,
}: {
  id: string;
  /** İadenin çekileceği ödeme(ler) (ilki seçili). */
  payments: readonly FundingChoice[];
  currency: string;
  /** Seçilebilir kalemler (ödeme ayrıntısı); verilmezse `fixedLineId` ya da kalemsiz. */
  lines?: readonly string[];
  fixedLineId?: string;
  /** Go'nun iade bekleyen tutarı (başlangıç değeri). */
  amount?: number;
  reason?: (typeof REASONS)[number];
  onDone: (refund: RefundDTO) => void | Promise<void>;
}) {
  const t = useTranslations('admin.finance.refunds.create');
  const label = useEnumLabel();
  const schema = useMemo(
    () =>
      z.object({
        payment_id: B.payment_id,
        order_line_id: blankAsUndefined(B.order_line_id),
        amount: moneyInputSchema(B.amount),
        reason: B.reason,
        reason_note: blankAsUndefined(B.reason_note),
        target_iban: trIbanSchema(B.target_iban),
      }),
    [],
  );
  return (
    <StepForm
      id={id}
      submitLabel={t('submit')}
      schema={schema}
      defaults={{
        payment_id: payments[0]?.payment_id ?? '',
        order_line_id: fixedLineId ?? NO_LINE,
        amount: moneyInputValue(amount),
        reason: reason ?? 'other',
        reason_note: '',
        target_iban: '',
      }}
      labels={{
        payment_id: t('payment'),
        ...(lines ? { order_line_id: t('line') } : {}),
        amount: t('amount'),
        reason: t('reason'),
        reason_note: t('note'),
        target_iban: t('iban'),
      }}
      run={async (values, keyFor) => {
        const body = {
          payment_id: values.payment_id,
          amount: values.amount,
          reason: values.reason,
          target_iban: values.target_iban,
          ...(values.order_line_id ? { order_line_id: values.order_line_id } : {}),
          ...(values.reason_note ? { reason_note: values.reason_note } : {}),
        };
        return okData(await adminCreateRefund(body, { headers: keyFor(body) }));
      }}
      onDone={onDone}
    >
      <SelectField
        name="payment_id"
        options={payments.map((p) => ({
          value: p.payment_id,
          label:
            p.available_amount !== undefined
              ? t('paymentOption', {
                  id: p.payment_id.slice(0, 8),
                  amount: formatMoney(p.available_amount, currency),
                })
              : t('paymentOptionPlain', { id: p.payment_id.slice(0, 8) }),
        }))}
        required
      />
      {lines ? (
        <SelectField
          name="order_line_id"
          empty={t('noLine')}
          options={lines.map((line) => ({ value: line, label: line }))}
          hint={t('lineHint')}
        />
      ) : null}
      <TextField name="amount" inputMode="decimal" hint={t('amountHint')} required />
      <SelectField
        name="reason"
        options={REASONS.map((value) => ({
          value,
          label: label('admin.finance.refunds.reasons', value),
        }))}
        required
      />
      <TextAreaField name="reason_note" hint={t('noteHint')} rows={2} />
      <TextField
        name="target_iban"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        hint={t('ibanHint')}
        required
      />
    </StepForm>
  );
}
