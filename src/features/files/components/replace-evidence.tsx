'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { ToggleSection } from '@/components/actions/toggle-section';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import type { EvidenceUploadTarget } from '../evidence';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '../upload';

/** Yeniden doğrulama kanıtı (`reauth` alanı) bu formda değeriyle; boş kalan kanıt gövdeye girmez. */
export type ReplaceReauthProof = { password?: string; totp_code?: string };

/**
 * Uç çağrısı: yeni dosyanın kimliğiyle gövdeyi kurar, `keyFor(gövde)` ile `Idempotency-Key` başlığını alır; R uçta
 * (`reauth` verildiyse) formun kanıtı üçüncü argümandır.
 */
export type ReplaceSend = (
  fileId: string,
  keyFor: (body: unknown) => Record<string, string>,
  reauth?: ReplaceReauthProof,
) => Promise<unknown>;

/**
 * R uç (BE-154b: havale iade dekontu, banka hesabı kanıtı): ucun sözleşme şemasının `reauth`'u (Orval Zod
 * `…Body.shape.reauth`) ve hesabın kanıt türü (`reauthKind(mfaEnabled)`).
 */
export type ReplaceReauth = {
  kind: ReauthKind;
  contract: Parameters<typeof reauthSchema>[0];
};

/**
 * Reddedilmiş kanıtı yeniden yükle (BE-154; tek kalıp, türden bağımsız): düğme yerinde formu açar (`ToggleSection`),
 * dosya amaca göre ön denetlenir (`fileSchema`, sözleşmenin `UPLOAD_RULES`'u), yükleme `uploadAndAttach` (org dosyası
 * `target.orgId` ile; uç başarısızsa bağlanmamış dosya silinir) → `send` (ör. `adminReplacePayoutReceipt`,
 * `replaceOrderLineEvidence`; `Idempotency-Key` gerçek gövdeyle). Go'nun 409'ları (`files.not_rejected`: dosya artık
 * reddedilmiş değil; `files.rejected`/`files.not_clean`/`files.already_attached`; kaydın durumu) form özetinde.
 * Başarıda sunucu verisi yenilenir: yeni dosya taranırken durum `pending` görünür. R uçta (`reauth`) form parola ya da
 * TOTP alanını da taşır (BE-154b). `awaitScan`: uç taranmamış dosyayı reddediyorsa (teslim kanıtı, BE-158: 409
 * `files.not_clean`) yükleme bağlamadan önce taramayı bekler (`uploadAndAttach`; virüslü ya da süre dolarsa form
 * iletisi, dosya silinir). Diğer uçlar taramadaki dosyayı kabul eder (BE-154/154b), beklemez.
 */
export function ReplaceEvidence({
  id,
  target,
  send,
  reauth,
  awaitScan = false,
}: {
  id: string;
  target: EvidenceUploadTarget;
  send: ReplaceSend;
  reauth?: ReplaceReauth;
  awaitScan?: boolean;
}) {
  const t = useTranslations(`evidence.${target.purpose}`);
  return (
    <ToggleSection label={t('replace')}>
      {(close) => (
        <ReplaceForm
          id={id}
          target={target}
          send={send}
          reauth={reauth}
          awaitScan={awaitScan}
          onClose={close}
        />
      )}
    </ToggleSection>
  );
}

function ReplaceForm({
  id,
  target,
  send,
  reauth,
  awaitScan,
  onClose,
}: {
  id: string;
  target: EvidenceUploadTarget;
  send: ReplaceSend;
  reauth: ReplaceReauth | undefined;
  awaitScan: boolean;
  onClose: () => void;
}) {
  const { purpose } = target;
  const t = useTranslations(`evidence.${purpose}`);
  const tActions = useTranslations('appShell.actions');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth?.kind ?? 'password');
  const schema = useMemo(
    () =>
      z.object({
        file: fileSchema(purpose),
        reauth: reauth ? reauthSchema(reauth.contract, reauth.kind) : z.undefined().optional(),
      }),
    [purpose, reauth],
  );
  const form = useApiForm(schema, reauth ? { reauth: EMPTY_REAUTH } : {});
  return (
    <div role="group" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount}>
        {t('replace')}
      </p>
      <p>{t('replaceIntro')}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ file: t('file'), ...(reauth ? reauthLabels : {}) }}
        submit={({ file, reauth: proof }) => {
          const attach = (fileId: string) =>
            send(fileId, (body) => idempotency.headers(body), proof);
          return guard(() =>
            target.orgId === undefined
              ? uploadAndAttach(file, target.purpose, attach, { awaitScan })
              : uploadAndAttach(file, target.purpose, attach, { orgId: target.orgId, awaitScan }),
          );
        }}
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
        {reauth ? <ReauthField kind={reauth.kind} /> : null}
        <SubmitButton>{t('replace')}</SubmitButton>
        <button type="button" onClick={onClose} className={buttonVariants({ variant: 'outline' })}>
          {tActions('cancel')}
        </button>
      </ApiForm>
    </div>
  );
}
