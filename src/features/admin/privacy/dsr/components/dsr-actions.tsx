'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  RadioGroup,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import { toZonedInput } from '@/features/events-manage/datetime';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminApproveDataRequest,
  adminCompleteDataRequest,
  adminDownloadDataExport,
  adminRejectDataRequest,
  adminUpdateDataRequest,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { DsrAdminDTO } from '@/lib/api/generated/model';
import {
  AdminCompleteDataRequestBody,
  AdminRejectDataRequestBody,
  AdminUpdateDataRequestBody,
} from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ToggleSection } from '../../../components/toggle-section';
import { instantField, KVKK_TIME_ZONE as TZ } from '../../forms';
import { dsrHint, dsrOutcome } from '../model';

/**
 * Başvuru üzerindeki işlemler (03 §5.22; WEB-018): üstlen / kimlik doğrulandı / işlemde / yanıt taslağı
 * (`adminUpdateDataRequest`, `If-Match` = ayrıntının ETag'i), profil raporunun birinci ve ikinci onayı
 * (`adminApproveDataRequest`; dört göz Go'da: ikinci onaycı ilk onaycı olamaz, platform yöneticisi yalnız ikinci onay),
 * tamamla (`adminCompleteDataRequest`: geri alınamaz → açık onay kapısı + yeniden doğrulama; silme başvurusunda hesap
 * silinir), gerekçeli ret (`adminRejectDataRequest`: başvuruyu kapatır, kişiye bildirilir) ve dışa aktarma dosyası
 * (yalnız tıklanınca ≤ 5 dk'lık imzalı adres, `NO_STORE`; her indirme Go'da denetlenir).
 *
 * Bileşene yalnız işlemlerin gördüğü alanlar verilir; yanıt taslağı forma ön değer olur. Düğmeler `dsrHint` ipucuna
 * göre; karar Go'da. Her başarıdan sonra sayfa yeniden okunur (`router.refresh()`).
 */
export type DsrActionFields = Pick<
  DsrAdminDTO,
  | 'dsr_id'
  | 'status'
  | 'type'
  | 'user_id'
  | 'assigned_to'
  | 'identity_verified_at'
  | 'first_approver'
  | 'second_approver'
  | 'export_available'
  | 'response_summary'
>;

export function DsrActions({
  dsr,
  etag,
  me,
  roles,
  reauth,
}: {
  dsr: DsrActionFields;
  etag?: string;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.privacy.dsr.actions');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const hint = dsrHint(dsr, me, roles);
  const version = useEtagVersion(etag);
  const done = (key: 'updated' | 'approved' | 'completed' | 'rejected') => {
    setNotice(t(`done.${key}`));
    router.refresh();
  };

  return (
    <SectionCard aria-labelledby="admin-dsr-actions-title">
      <h2 id="admin-dsr-actions-title">{t('title')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {hint.own ? <p>{t('own')}</p> : null}
      {hint.blockers.map((b) => (
        <p key={b}>{t(`blockers.${b}`)}</p>
      ))}
      {hint.download ? (
        <ActionButton
          run={() => openSignedDownload(() => adminDownloadDataExport(dsr.dsr_id, NO_STORE))}
        >
          {t('download')}
        </ActionButton>
      ) : null}
      {hint.steps.includes('update') ? (
        <Fragment key={version.generation}>
          <StaleNotice stale={version.stale} />
          <ToggleSection label={t('update.open')}>
            {(close) => (
              <UpdateForm
                dsr={dsr}
                me={me}
                version={version}
                onCancel={close}
                onDone={() => {
                  close();
                  done('updated');
                }}
              />
            )}
          </ToggleSection>
        </Fragment>
      ) : null}
      {hint.steps.includes('approveFirst') ? (
        <ApproveButton dsrId={dsr.dsr_id} stage="first" onDone={() => done('approved')} />
      ) : null}
      {hint.steps.includes('approveSecond') ? (
        <ApproveButton dsrId={dsr.dsr_id} stage="second" onDone={() => done('approved')} />
      ) : null}
      {hint.steps.includes('complete') ? (
        <CompleteForm dsr={dsr} reauth={reauth} onDone={() => done('completed')} />
      ) : null}
      {hint.steps.includes('reject') ? (
        <RejectSection dsrId={dsr.dsr_id} onDone={() => done('rejected')} />
      ) : null}
    </SectionCard>
  );
}

const U = AdminUpdateDataRequestBody.shape;
const WORK_STATUSES = U.status.unwrap().options;

const updateSchema = z.object({
  status: blankAsUndefined(U.status),
  take: z.boolean(),
  identity_verified_at: instantField(false),
  response_summary: U.response_summary,
});

function UpdateForm({
  dsr,
  me,
  version,
  onCancel,
  onDone,
}: {
  dsr: DsrActionFields;
  me: string;
  version: EtagVersion;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.dsr.actions.update');
  const tStatus = useTranslations('admin.privacy.dsr.statuses');
  const guard = useStepUpGuard();
  const workStatus = WORK_STATUSES.find((s) => s === dsr.status) ?? '';
  const form = useApiForm(updateSchema, {
    status: workStatus,
    take: false,
    identity_verified_at: toZonedInput(dsr.identity_verified_at, TZ),
    response_summary: dsr.response_summary ?? '',
  });
  return (
    <ApiForm
      id={`dsr-update-${dsr.dsr_id}`}
      form={form}
      labels={{
        status: t('status'),
        take: t('take'),
        identity_verified_at: t('identityVerifiedAt'),
        response_summary: t('responseSummary'),
      }}
      submit={({ take, ...values }) =>
        guard(async () => {
          // "Üstlen" kutusu gövdede `assigned_to` = oturumdaki kişi; diğer alanlar yalnız değiştiyse.
          const body = {
            ...dirtyValues(values, form.formState.dirtyFields),
            ...(take ? { assigned_to: me } : {}),
          };
          return okData(
            await version.send((headers) => adminUpdateDataRequest(dsr.dsr_id, body, { headers })),
          );
        })
      }
      onSuccess={onDone}
    >
      <RadioGroup
        name="status"
        options={WORK_STATUSES.map((value) => ({
          value,
          label: tStatus(value),
          description: t(`statusHints.${value}`),
        }))}
      />
      {dsr.assigned_to !== me ? <CheckboxField name="take" hint={t('takeHint')} /> : null}
      <TextField
        name="identity_verified_at"
        type="datetime-local"
        hint={dsr.identity_verified_at ? t('identityVerifiedAtSetHint') : t('identityHint')}
      />
      <TextAreaField name="response_summary" hint={t('responseSummaryHint')} rows={6} />
      <SubmitButton>{t('submit')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

function ApproveButton({
  dsrId,
  stage,
  onDone,
}: {
  dsrId: string;
  stage: 'first' | 'second';
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.dsr.actions.approve');
  const idempotency = useIdempotencyKeeper();
  const body = { stage };
  return (
    <SectionCard aria-labelledby={`dsr-approve-${stage}-title`}>
      <h3 id={`dsr-approve-${stage}-title`}>{t(`${stage}.title`)}</h3>
      <p>{t(`${stage}.body`)}</p>
      <ActionButton
        confirm={t(`${stage}.confirm`)}
        run={async () =>
          okData(await adminApproveDataRequest(dsrId, body, { headers: idempotency.headers(body) }))
        }
        onDone={() => {
          idempotency.reset();
          onDone();
        }}
      >
        {t(`${stage}.submit`)}
      </ActionButton>
    </SectionCard>
  );
}

const C = AdminCompleteDataRequestBody.shape;

function CompleteForm({
  dsr,
  reauth,
  onDone,
}: {
  dsr: DsrActionFields;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.dsr.actions.complete');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      response_summary: filled(C.response_summary),
      reauth: reauthSchema(C.reauth, reauth),
    }),
    { response_summary: dsr.response_summary ?? '', reauth: EMPTY_REAUTH },
  );
  const outcome = dsrOutcome(dsr);
  return (
    <SectionCard aria-labelledby="dsr-complete-title">
      <h3 id="dsr-complete-title">{t('title')}</h3>
      <AcknowledgeGate warning={t(`warnings.${outcome}`)} label={t('ack')}>
        <ApiForm
          id={`dsr-complete-${dsr.dsr_id}`}
          form={form}
          labels={{ response_summary: t('responseSummary'), ...reauthLabels }}
          submit={(body) =>
            guard(async () =>
              okData(
                await adminCompleteDataRequest(dsr.dsr_id, body, {
                  headers: idempotency.headers(body),
                }),
              ),
            )
          }
          onSuccess={() => {
            idempotency.reset();
            onDone();
          }}
        >
          <TextAreaField
            name="response_summary"
            hint={t('responseSummaryHint')}
            rows={6}
            required
          />
          <ReauthField kind={reauth} />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </AcknowledgeGate>
    </SectionCard>
  );
}

function RejectSection({ dsrId, onDone }: { dsrId: string; onDone: () => void }) {
  const t = useTranslations('admin.privacy.dsr.actions.reject');
  const idempotency = useIdempotencyKeeper();
  return (
    <SectionCard aria-labelledby="dsr-reject-title">
      <h3 id="dsr-reject-title">{t('title')}</h3>
      <AcknowledgeGate warning={t('warning')} label={t('ack')}>
        <ReasonAction
          id={`dsr-reject-${dsrId}`}
          label={t('submit')}
          field="rejection_reason"
          reasonLabel={t('reason')}
          hint={t('reasonHint')}
          schema={filled(AdminRejectDataRequestBody.shape.rejection_reason)}
          run={async (rejection_reason) => {
            const body = { rejection_reason };
            return okData(
              await adminRejectDataRequest(dsrId, body, { headers: idempotency.headers(body) }),
            );
          }}
          onDone={() => {
            idempotency.reset();
            onDone();
          }}
        />
      </AcknowledgeGate>
    </SectionCard>
  );
}
