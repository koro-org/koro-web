'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import type { EvidenceFileState } from '@/features/files/evidence';
import {
  maxMegabytes,
  optionalFileSchema,
  UPLOAD_RULES,
  uploadAndAttach,
} from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { useRouter } from '@/i18n/navigation';
import {
  getOrderLineEvidence,
  markOrderLineFulfilled,
  replaceOrderLineEvidence,
} from '@/lib/api/generated/endpoints/orders/orders';
import type { MarkInputBody, ReplaceEvidenceInputBody } from '@/lib/api/generated/model';
import { MarkOrderLineFulfilledBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Satılan kalemin teslim eylemleri (WEB-012; BE-093, 03 §5.15 `orders.line.mark_fulfilled` / `read_evidence`):
 *
 * - "Teslim edildi" işareti (`markOrderLineFulfilled`): isteğe bağlı not ve kanıt dosyası (`delivery_evidence`,
 *   satıcı org'un yüklemesi: `orgId`). Alıcının itiraz penceresi Go'da başlar; kanıt kaleme kalıcı bağlanır.
 *   Yalnız ödenmiş siparişin bekleyen kalemi (ipucu; Go 409 `orders.order_not_paid` / `orders.invalid_state`).
 * - Kanıt indirme (`getOrderLineEvidence`): ≤ 5 dk imzalı adres yalnız tıklanınca alınır, önbelleğe girmez
 *   (`openSignedDownload` + `NO_STORE`); her indirme Go'da denetlenir.
 * - Reddedilmiş kanıt (BE-154, `fulfillment_evidence_file_state`): indirme yerine rozet + "kanıtı yeniden yükle"
 *   (`replaceOrderLineEvidence`, işaretle ile aynı hücre; yeni `delivery_evidence` satıcı org'un yüklemesi). Teslim ve
 *   itiraz penceresi değişmez; Go 409 `files.not_rejected` / `orders.invalid_state`. BE-158: yalnız açık kalemde
 *   (`evidenceOpen`, `deliveryEvidenceOpen`); kapalı kalemde "artık yenilenemez". Yeni dosya taramayı geçince bağlanır
 *   (`ReplaceEvidence`, 409 `files.not_clean`); yenilenen kanıtta "yenilendi (tarih)" damgası (`evidenceReplacedAt`).
 */
export type LineDeliveryProps = {
  orgId: string;
  lineId: string;
  fulfillmentStatus: string;
  /** Siparişin bu satıcının kalemlerinden durumu (`seller_status`, BE-141; Q-31). */
  sellerStatus: string;
  hasEvidence: boolean;
  /** Kanıt dosyasının durumu (BE-154); yoksa indirme açık. */
  evidenceState?: EvidenceFileState;
  /** Kalem açık mı (BE-158, `deliveryEvidenceOpen`): kapalı kalemde reddedilmiş kanıt yenilenmez. */
  evidenceOpen: boolean;
  /** Kanıtın son yenilenme anı (`fulfillment_evidence_replaced_at`, BE-158). */
  evidenceReplacedAt?: string;
};

export function LineDelivery({
  orgId,
  lineId,
  fulfillmentStatus,
  sellerStatus,
  hasEvidence,
  evidenceState,
  evidenceOpen,
  evidenceReplacedAt,
}: LineDeliveryProps) {
  const t = useTranslations('sales.delivery');
  return (
    <>
      {fulfillmentStatus === 'pending' ? (
        sellerStatus === 'awaiting_payment' ? (
          <p>{t('awaitingPayment')}</p>
        ) : (
          <MarkFulfilled orgId={orgId} lineId={lineId} />
        )
      ) : null}
      {hasEvidence ? (
        <EvidenceFile
          purpose="delivery_evidence"
          state={evidenceState}
          closed={!evidenceOpen}
          replacedAt={evidenceReplacedAt}
          download={
            <ActionButton
              run={() => openSignedDownload(() => getOrderLineEvidence(lineId, NO_STORE))}
            >
              {t('downloadEvidence')}
            </ActionButton>
          }
          replace={
            <ReplaceEvidence
              id={`replace-evidence-${lineId}`}
              target={{ purpose: 'delivery_evidence', orgId }}
              awaitScan
              send={async (fileId, keyFor) => {
                const body: ReplaceEvidenceInputBody = { evidence_file_id: fileId };
                return okData(
                  await replaceOrderLineEvidence(lineId, body, { headers: keyFor(body) }),
                );
              }}
            />
          }
        />
      ) : null}
    </>
  );
}

const B = MarkOrderLineFulfilledBody.shape;
const markSchema = z.object({
  note: blankAsUndefined(B.note),
  evidence: optionalFileSchema('delivery_evidence'),
});

function MarkFulfilled({ orgId, lineId }: { orgId: string; lineId: string }) {
  const t = useTranslations('sales.delivery');
  const [open, setOpen] = useState(false);
  const returnFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        ref={button}
        onClick={() => setOpen(true)}
        className={buttonVariants({ variant: 'outline' })}
      >
        {t('mark')}
      </button>
    );
  }
  return (
    <MarkForm
      orgId={orgId}
      lineId={lineId}
      onClose={() => {
        returnFocus.current = true;
        setOpen(false);
      }}
    />
  );
}

function MarkForm({
  orgId,
  lineId,
  onClose,
}: {
  orgId: string;
  lineId: string;
  onClose: () => void;
}) {
  const t = useTranslations('sales.delivery');
  const tActions = useTranslations('appShell.actions');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const form = useApiForm(markSchema, { note: '' });
  const id = `mark-${lineId}`;
  return (
    <div role="group" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount}>
        {t('markTitle')}
      </p>
      <p>{t('markIntro')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ note: t('note'), evidence: t('evidence') }}
        submit={(values) =>
          guard(async () => {
            const mark = async (evidenceFileId?: string) => {
              const body: MarkInputBody = {
                ...(values.note ? { note: values.note } : {}),
                ...(evidenceFileId ? { evidence_file_id: evidenceFileId } : {}),
              };
              return okData(
                await markOrderLineFulfilled(lineId, body, {
                  headers: idempotency.headers(body),
                }),
              );
            };
            return values.evidence
              ? uploadAndAttach(values.evidence, 'delivery_evidence', mark, {
                  orgId,
                  keeper: uploads.begin(values.note, [values.evidence]),
                })
              : mark();
          })
        }
        onSuccess={() => {
          idempotency.reset();
          onClose();
          router.refresh();
        }}
      >
        <TextAreaField name="note" rows={3} hint={t('noteHint')} />
        <FileField
          name="evidence"
          accept={UPLOAD_RULES.delivery_evidence.mime_types}
          hint={t('evidenceHint', { mb: maxMegabytes('delivery_evidence') })}
        />
        <SubmitButton>{tActions('confirm', { action: t('mark') })}</SubmitButton>
        <button type="button" onClick={onClose} className={buttonVariants({ variant: 'outline' })}>
          {tActions('cancel')}
        </button>
      </ApiForm>
    </div>
  );
}
