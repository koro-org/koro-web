'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { adminSuspendOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  AdminSuspendOrgBody,
  adminSuspendOrgBodyOrgReasonMax,
  adminSuspendOrgBodyOrgReasonMin,
} from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

const S = AdminSuspendOrgBody.shape;

/**
 * Kuruluşu askıya alma formu (`adminSuspendOrg`, pad · R; BE-252, WEB-134). İki metin ayrı alandadır, birbirinin
 * yerine geçmez:
 *
 * - `org_reason`: kuruluşun yöneticilerine e-postayla gider ve askı sürdükçe panellerinde görünür. Sözleşmede isteğe
 *   bağlı, burada **zorunlu** (Q-111: nedeni yazan e-posta); boşken form gönderilmez, yani `""` hiç gitmez.
 * - `reason`: iç not, yalnız denetim kaydına girer.
 *
 * Yeniden doğrulama, MFA adımı ve `Idempotency-Key` `ReasonReauthForm` ile aynı kalıp.
 */
export function SuspendOrgForm({
  orgId,
  reauth,
  onDone,
}: {
  orgId: string;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.orgs.actions');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      org_reason: z.string().trim().pipe(S.org_reason.unwrap()),
      reason: S.reason,
      reauth: reauthSchema(S.reauth, reauth),
    }),
    { org_reason: '', reason: '', reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id="admin-org-suspend"
      form={form}
      labels={{ org_reason: t('orgReason'), reason: t('internalNote'), ...reauthLabels }}
      submit={(body) =>
        guard(async () =>
          okData(await adminSuspendOrg(orgId, body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        onDone();
      }}
    >
      <p>{t('suspendIntro')}</p>
      <TextAreaField
        name="org_reason"
        hint={t('orgReasonHint', {
          min: adminSuspendOrgBodyOrgReasonMin,
          max: adminSuspendOrgBodyOrgReasonMax,
        })}
        rows={3}
        required
      />
      <TextAreaField name="reason" hint={t('internalNoteHint')} rows={3} required />
      <ReauthField kind={reauth} />
      <SubmitButton destructive>{t('suspend')}</SubmitButton>
    </ApiForm>
  );
}
