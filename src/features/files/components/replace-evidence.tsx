'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { ToggleSection } from '@/components/actions/toggle-section';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import type { EvidenceUploadTarget } from '../evidence';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '../upload';

/** Uç çağrısı: yeni dosyanın kimliğiyle gövdeyi kurar, `keyFor(gövde)` ile `Idempotency-Key` başlığını alır. */
export type ReplaceSend = (
  fileId: string,
  keyFor: (body: unknown) => Record<string, string>,
) => Promise<unknown>;

/**
 * Reddedilmiş kanıtı yeniden yükle (BE-154; tek kalıp, türden bağımsız): düğme yerinde formu açar (`ToggleSection`),
 * dosya amaca göre ön denetlenir (`fileSchema`, sözleşmenin `UPLOAD_RULES`'u), yükleme `uploadAndAttach` (org dosyası
 * `target.orgId` ile; uç başarısızsa bağlanmamış dosya silinir) → `send` (ör. `adminReplacePayoutReceipt`,
 * `replaceOrderLineEvidence`; `Idempotency-Key` gerçek gövdeyle). Go'nun 409'ları (`files.not_rejected`: dosya artık
 * reddedilmiş değil; `files.rejected`/`files.not_clean`/`files.already_attached`; kaydın durumu) form özetinde.
 * Başarıda sunucu verisi yenilenir: yeni dosya taranırken durum `pending` görünür.
 */
export function ReplaceEvidence({
  id,
  target,
  send,
}: {
  id: string;
  target: EvidenceUploadTarget;
  send: ReplaceSend;
}) {
  const t = useTranslations(`evidence.${target.purpose}`);
  return (
    <ToggleSection label={t('replace')}>
      {(close) => <ReplaceForm id={id} target={target} send={send} onClose={close} />}
    </ToggleSection>
  );
}

function ReplaceForm({
  id,
  target,
  send,
  onClose,
}: {
  id: string;
  target: EvidenceUploadTarget;
  send: ReplaceSend;
  onClose: () => void;
}) {
  const { purpose } = target;
  const t = useTranslations(`evidence.${purpose}`);
  const tActions = useTranslations('appShell.actions');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const schema = useMemo(() => z.object({ file: fileSchema(purpose) }), [purpose]);
  const form = useApiForm(schema, {});
  const attach = (fileId: string) => send(fileId, (body) => idempotency.headers(body));
  return (
    <div role="group" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount}>
        {t('replace')}
      </p>
      <p>{t('replaceIntro')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ file: t('file') }}
        submit={({ file }) =>
          guard(() =>
            target.orgId === undefined
              ? uploadAndAttach(file, target.purpose, attach)
              : uploadAndAttach(file, target.purpose, attach, { orgId: target.orgId }),
          )
        }
        onSuccess={() => {
          idempotency.reset();
          onClose();
          router.refresh();
        }}
      >
        <FileField
          name="file"
          accept={UPLOAD_RULES[purpose].mime_types}
          hint={t('fileHint', { mb: maxMegabytes(purpose) })}
          required
        />
        <SubmitButton>{t('replace')}</SubmitButton>
        <button type="button" onClick={onClose}>
          {tActions('cancel')}
        </button>
      </ApiForm>
    </div>
  );
}
