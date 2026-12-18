'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  FileField,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import {
  maxMegabytes,
  optionalFileSchema,
  UPLOAD_RULES,
  uploadAndAttach,
} from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { trIbanSchema } from '@/features/payees/iban';
import { useRouter } from '@/i18n/navigation';
import { createOrderRefundRequest } from '@/lib/api/generated/endpoints/payments/payments';
import type { CreateRefundRequestInputBody } from '@/lib/api/generated/model';
import { CreateOrderRefundRequestBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatMoney, moneyInputSchema, moneyInputValue } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

import { type RefundOptionView, SENT_PARAM } from '../model';

/**
 * Alıcının iade talebi formu (`createOrderRefundRequest`; Q-26/Q-29, BE-132; WEB-024): siparişin **tek kalemi** için
 * tutar, neden + açıklama, iadenin gideceği IBAN ve isteğe bağlı kanıt dosyası. Talebi şirket sahibi/yöneticisi açar
 * (düğme ipucu `companyAdminHint`; Go denetler).
 *
 * - **Tutar istemcide hesaplanmaz:** başlangıç değeri ve üst sınır Go'nun `refundable_amount`'u (kuruş); TL girdisi
 *   kuruşa basamak işlemiyle çevrilir ve sınırla yalnız karşılaştırılır (`moneyInputSchema` + `MoneyLimit`). Yetkili
 *   denetim Go'da (422 `orders.refund_exceeds_paid`; süre 409 `payments.refund_request_window_closed`, bekleyen talep
 *   409 `payments.refund_request_open`).
 * - IBAN biçim + mod-97 ön denetimi (`trIbanSchema`), otomatik doldurma kapalı; tam değer yalnız bu formun girdisinde ve
 *   isteğin gövdesindedir, sonra hep Go'nun maskeli değeri gösterilir.
 * - Kanıt `refund_request_evidence` amacıyla **şirket adına** yüklenir (`orgId`), kimliği gövdeye girer; talep
 *   başarısızsa bağlanmamış dosya silinir (`uploadAndAttach`).
 * - `Idempotency-Key` zorunlu: anahtar gövdeye bağlı (aynı gövdeyle yeniden deneme aynı anahtar), başarıda sıfırlanır.
 *   Başarıda İadeler listesine dönülür (`?gonderildi=1` → "talebin gönderildi" bandı; WEB-114).
 */
const B = CreateOrderRefundRequestBody.shape;
const REASONS = B.reason.options;
export const AMOUNT_TOO_BIG_KEY = 'refundRequests.form.amountTooBig';

export function RefundRequestForm({
  orgId,
  orderId,
  currency,
  line,
  onCancel,
  onSent,
}: {
  orgId: string;
  orderId: string;
  currency: string;
  line: Pick<RefundOptionView, 'order_line_id' | 'title' | 'refundable_amount'>;
  onCancel: () => void;
  /**
   * Başarıda, listeye dönmeden önce (yan panel kapanır: aynı sayfaya istemci gezinmesinde panel bileşeni yeniden
   * kurulmaz, açık kalırsa modal ana içeriği örter).
   */
  onSent?: () => void;
}) {
  const t = useTranslations('refundRequests.form');
  const tReasons = useTranslations('refundRequests.reasons');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const max = line.refundable_amount;
  const schema = useMemo(
    () =>
      z.object({
        amount: moneyInputSchema(B.amount, { max, message: AMOUNT_TOO_BIG_KEY }),
        reason: B.reason,
        explanation: B.explanation,
        target_iban: trIbanSchema(B.target_iban),
        evidence: optionalFileSchema('refund_request_evidence'),
      }),
    [max],
  );
  const form = useApiForm(schema, {
    amount: moneyInputValue(max),
    reason: 'not_fulfilled',
    explanation: '',
    target_iban: '',
  });
  const id = `refund-request-${line.order_line_id}`;
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{
        amount: t('amount'),
        reason: t('reason'),
        explanation: t('explanation'),
        target_iban: t('iban'),
        evidence: t('evidence'),
      }}
      submit={(values) =>
        guard(async () => {
          const content: CreateRefundRequestInputBody = {
            order_line_id: line.order_line_id,
            amount: values.amount,
            reason: values.reason,
            explanation: values.explanation,
            target_iban: values.target_iban,
          };
          const send = async (evidenceFileId?: string) => {
            const body: CreateRefundRequestInputBody = {
              ...content,
              ...(evidenceFileId ? { evidence_file_id: evidenceFileId } : {}),
            };
            return okData(
              await createOrderRefundRequest(orgId, orderId, body, {
                headers: idempotency.headers(body),
              }),
            );
          };
          return values.evidence
            ? uploadAndAttach(values.evidence, 'refund_request_evidence', send, {
                orgId,
                keeper: uploads.begin(content, [values.evidence]),
              })
            : send();
        })
      }
      onSuccess={() => {
        idempotency.reset();
        onSent?.();
        // koro-design `iadeler.html?durum=gonderildi`: liste, üstte "talebin gönderildi" bandı.
        router.push(`${orgPanelPaths('company', orgId).company.refundRequests}?${SENT_PARAM}=1`);
      }}
    >
      <TextField
        name="amount"
        inputMode="decimal"
        hint={t('amountHint', { max: formatMoney(max, currency) })}
        required
      />
      <SelectField
        name="reason"
        options={REASONS.map((value) => ({ value, label: tReasons(value) }))}
        required
      />
      <TextAreaField name="explanation" rows={4} required />
      <TextField
        name="target_iban"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        hint={t('ibanHint')}
        required
      />
      <FileField
        name="evidence"
        accept={UPLOAD_RULES.refund_request_evidence.mime_types}
        hint={t('evidenceHint', { mb: maxMegabytes('refund_request_evidence') })}
      />
      <p className={ikincilClassName}>{t('reviewNote')}</p>
      <div className="flex flex-wrap gap-3 border-t pt-4">
        <button
          type="button"
          onClick={onCancel}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {t('cancel')}
        </button>
        <SubmitButton>{t('submit')}</SubmitButton>
      </div>
    </ApiForm>
  );
}
