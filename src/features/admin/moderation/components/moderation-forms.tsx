'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';
import { adminModerateOrg, adminModeratePost } from '@/lib/api/generated/endpoints/feed/feed';
import type { OrgModerationDTO, PostModerationDTO } from '@/lib/api/generated/model';
import { AdminModerateOrgBody, AdminModeratePostBody } from '@/lib/api/generated/zod/feed/feed.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { MODERATION_REASON_CODES, postModerationActions } from '../model';

/**
 * Moderasyon kararı formları (03 §5.7 `feed.post.moderate`, `feed.org.moderate`: moderatör + pad; WEB-015). Gerekçe
 * kodu yazar org'a gösterilir, not yalnız moderatörlere. Şikâyetten gelindiyse karar o şikâyete bağlanır (`report_id`;
 * şikâyeti "işlem yapıldı" diye kapatmak için önce bağlı karar gerekir: Go 409 `feed.moderation_action_required`).
 * Kimse yazar rolü taşıdığı ya da üyesi olduğu org'un içeriğini modere edemez (Go 403). Org kısıtlaması bitiş zamanı
 * ister (en çok bir yıl; Türkiye saati); org'un paylaşımını durdurma yalnız platform yöneticisi (ipucu `canSuspend`).
 */
const P = AdminModeratePostBody.shape;
const O = AdminModerateOrgBody.shape;

function useReasonOptions() {
  const t = useTranslations('admin.moderation.reasonCodes');
  return MODERATION_REASON_CODES.map((value) => ({ value, label: t(value) }));
}

export function ModeratePostForm({
  id,
  postId,
  status,
  reportId,
  onDone,
}: {
  id: string;
  postId: string;
  status: string;
  reportId?: string;
  onDone: (result: PostModerationDTO) => void | Promise<void>;
}) {
  const t = useTranslations('admin.moderation.post');
  const reasons = useReasonOptions();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const actions = postModerationActions(status);
  const schema = useMemo(
    () =>
      z.object({
        action: P.action,
        reason_code: P.reason_code,
        note: blankAsUndefined(P.note),
      }),
    [],
  );
  const form = useApiForm(schema, { reason_code: '', note: '' });
  if (actions.length === 0) return null;
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ action: t('action'), reason_code: t('reasonCode'), note: t('note') }}
      submit={(values) =>
        guard(async () => {
          const body = { ...values, ...(reportId ? { report_id: reportId } : {}) };
          return okData(
            await adminModeratePost(postId, body, { headers: idempotency.headers(body) }),
          );
        })
      }
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      <RadioGroup
        name="action"
        options={actions.map((value) => ({ value, label: t(`actions.${value}`) }))}
        required
      />
      <SelectField
        name="reason_code"
        empty={t('chooseReason')}
        options={reasons}
        hint={t('reasonCodeHint')}
        required
      />
      <TextAreaField name="note" hint={t('noteHint')} rows={3} />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}

export function ModerateOrgForm({
  id,
  orgId,
  reportId,
  canSuspend,
  onDone,
}: {
  id: string;
  orgId: string;
  reportId?: string;
  canSuspend: boolean;
  onDone: (result: OrgModerationDTO) => void | Promise<void>;
}) {
  const t = useTranslations('admin.moderation.org');
  const reasons = useReasonOptions();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const actions = O.action.options.filter((a) => canSuspend || a !== 'suspend_org');
  const schema = useMemo(
    () =>
      z
        .object({
          action: O.action,
          reason_code: O.reason_code,
          note: blankAsUndefined(O.note),
          restricted_until: zonedTime(DEFAULT_EVENT_TIMEZONE, false),
        })
        .superRefine((value, ctx) => {
          // Sözleşme: `restricted_until` yalnız kısıtlamada ve orada zorunlu; erken geri bildirim, Go yine denetler.
          if (value.action === 'restrict_org' && !value.restricted_until) {
            ctx.addIssue({
              code: 'custom',
              path: ['restricted_until'],
              message: FORM_ERROR_KEYS.required,
            });
          }
        }),
    [],
  );
  const form = useApiForm(schema, { reason_code: '', note: '', restricted_until: '' });
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{
        action: t('action'),
        reason_code: t('reasonCode'),
        note: t('note'),
        restricted_until: t('restrictedUntil'),
      }}
      submit={(values) =>
        guard(async () => {
          const { restricted_until, ...rest } = values;
          const body = {
            ...rest,
            ...(values.action === 'restrict_org' && restricted_until ? { restricted_until } : {}),
            ...(reportId ? { report_id: reportId } : {}),
          };
          return okData(
            await adminModerateOrg(orgId, body, { headers: idempotency.headers(body) }),
          );
        })
      }
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      <RadioGroup
        name="action"
        options={actions.map((value) => ({
          value,
          label: t(`actions.${value}`),
          description: t(`descriptions.${value}`),
        }))}
        required
      />
      <SelectField
        name="reason_code"
        empty={t('chooseReason')}
        options={reasons}
        hint={t('reasonCodeHint')}
        required
      />
      <TextField name="restricted_until" type="datetime-local" hint={t('restrictedUntilHint')} />
      <TextAreaField name="note" hint={t('noteHint')} rows={3} />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
