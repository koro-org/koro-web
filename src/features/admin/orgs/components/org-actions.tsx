'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import { CloseOrgForm } from '@/features/org/components/org-danger-forms';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminSetClubSensitivity } from '@/lib/api/generated/endpoints/directory/directory';
import {
  adminReactivateOrg,
  adminSuspendOrg,
  adminVerifyOrg,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { AdminSetClubSensitivityBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { AdminReactivateOrgBody, AdminSuspendOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { ADMIN_PATHS } from '@/lib/routes';

import { ReasonReauthForm } from '../../components/reason-reauth-form';
import { ToggleSection } from '../../components/toggle-section';
import { ModerateOrgForm } from '../../moderation/components/moderation-forms';
import { canHint } from '../../roles';
import { TaxIdReviewDecision } from './tax-id-review';

/**
 * Org yönetimi eylemleri (WEB-015; 03 §5.2, §5.3, §5.7). Düğmeler org durumu ve rol ipucuna göre; karar Go'da.
 * - Doğrula (`adminVerifyOrg`, pad): inceleme bekleyen şirket → etkin; reddetmek kapatmaktır.
 * - Vergi kimliği incelemesi (BE-206, BE-208; WEB-091, pad): onaylı şirketin üyesi kimliği değiştirince şirket açık
 *   kalır, karar burada (`TaxIdReviewDecision`: onay ya da gerekçeli ret = askı; `If-Match`, taraf ipucu).
 * - Askıya al / yeniden etkinleştir (`adminSuspendOrg`/`adminReactivateOrg`, pad · R): gerekçe + yeniden doğrulama.
 * - Moderasyon (`adminModerateOrg`, moderatör + pad; paylaşımı durdurma yalnız pad, k17).
 * - Kulübün hassas bayrağı (`adminSetClubSensitivity`, pad · R): üyelik gizlenir, kulübün kitle anahtarları silinir;
 *   inanç/siyaset/kimlik kulüpleri hassas kalır (Go 422).
 * - Kapat (`closeOrg`, pad · R; WEB-010 formu): geri alınamaz → açık onay kapısı (`AcknowledgeGate`).
 */
export function OrgAdminActions({
  org,
  sensitive,
  roles,
  reauth,
  taxIdReview,
}: {
  org: Pick<OrgPublicDTO, 'org_id' | 'kind' | 'status' | 'name'>;
  /** Kulüpse hassas bayrağı (`getClub.membership_private`); kulüp değilse yok. */
  sensitive?: boolean;
  roles: readonly string[];
  reauth: ReauthKind;
  /**
   * Şirketin karar bekleyen yeni vergi kimliği (`company.tax_id_review_requested_at`), `getOrg` ETag'i ve taraf ipucu
   * (oturumdaki kişi bu şirketin üyesi); bekleyen inceleme yoksa yok.
   */
  taxIdReview?: { requestedAt: string; etag?: string; party: boolean };
}) {
  const t = useTranslations('admin.orgs.actions');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const done = (
    key:
      | 'verified'
      | 'suspended'
      | 'reactivated'
      | 'moderated'
      | 'sensitivity'
      | 'taxIdApproved'
      | 'taxIdRejected',
  ) => {
    setNotice(t(`done.${key}`));
    router.refresh();
  };
  const manage = canHint(roles, 'orgManage');
  return (
    <section aria-labelledby="admin-org-actions-title">
      <h2 id="admin-org-actions-title">{t('title')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {manage && org.status === 'pending_review' ? <p>{t('reviewNote')}</p> : null}
      {manage && org.status === 'pending_review' ? (
        <ActionButton
          run={async () => okData(await adminVerifyOrg(org.org_id, {}))}
          confirm={t('verifyConfirm', { name: org.name })}
          onDone={() => done('verified')}
        >
          {t('verify')}
        </ActionButton>
      ) : null}
      {manage && taxIdReview && org.status !== 'closed' ? (
        <TaxIdReviewDecision
          orgId={org.org_id}
          requestedAt={taxIdReview.requestedAt}
          etag={taxIdReview.etag}
          party={taxIdReview.party}
          reauth={reauth}
          onDone={done}
        />
      ) : null}
      {manage && org.status === 'active' ? (
        <ToggleSection label={t('suspend')}>
          {() => (
            <ReasonReauthForm
              id="admin-org-suspend"
              contract={AdminSuspendOrgBody}
              reauth={reauth}
              reasonLabel={t('reason')}
              reasonHint={t('suspendHint')}
              submitLabel={t('suspend')}
              run={async (body, headers) =>
                okData(await adminSuspendOrg(org.org_id, body, { headers }))
              }
              onDone={() => done('suspended')}
            />
          )}
        </ToggleSection>
      ) : null}
      {manage && org.status === 'suspended' ? (
        <ToggleSection label={t('reactivate')}>
          {() => (
            <ReasonReauthForm
              id="admin-org-reactivate"
              contract={AdminReactivateOrgBody}
              reauth={reauth}
              reasonLabel={t('reason')}
              submitLabel={t('reactivate')}
              run={async (body, headers) =>
                okData(await adminReactivateOrg(org.org_id, body, { headers }))
              }
              onDone={() => done('reactivated')}
            />
          )}
        </ToggleSection>
      ) : null}
      {canHint(roles, 'orgModerate') && org.kind !== 'platform' ? (
        <SectionCard aria-labelledby="admin-org-moderate-title">
          <h3 id="admin-org-moderate-title">{t('moderateTitle')}</h3>
          <p>{t('moderateIntro')}</p>
          <ModerateOrgForm
            id="admin-org-moderate"
            orgId={org.org_id}
            canSuspend={canHint(roles, 'orgSuspendPosting')}
            onDone={() => done('moderated')}
          />
        </SectionCard>
      ) : null}
      {canHint(roles, 'clubManage') && org.kind === 'club' && sensitive !== undefined ? (
        <SensitivityForm
          clubId={org.org_id}
          sensitive={sensitive}
          reauth={reauth}
          onDone={() => done('sensitivity')}
        />
      ) : null}
      {manage && org.status !== 'closed' && org.kind !== 'platform' ? (
        <SectionCard aria-labelledby="admin-org-close-title">
          <h3 id="admin-org-close-title">{t('closeTitle')}</h3>
          <AcknowledgeGate warning={t('closeWarning')} label={t('closeAck')}>
            <CloseOrgForm orgId={org.org_id} reauth={reauth} doneHref={ADMIN_PATHS.orgs} />
          </AcknowledgeGate>
        </SectionCard>
      ) : null}
    </section>
  );
}

const S = AdminSetClubSensitivityBody.shape;
const SENSITIVE_REASONS = S.sensitive_reason.unwrap().options;

function SensitivityForm({
  clubId,
  sensitive,
  reauth,
  onDone,
}: {
  clubId: string;
  sensitive: boolean;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.orgs.sensitivity');
  const tReasons = useTranslations('club.sensitivity.reasons');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z
      .object({
        is_sensitive: S.is_sensitive,
        sensitive_reason: blankAsUndefined(S.sensitive_reason),
        reauth: reauthSchema(S.reauth, reauth),
      })
      .superRefine((value, ctx) => {
        if (value.is_sensitive && !value.sensitive_reason) {
          ctx.addIssue({
            code: 'custom',
            path: ['sensitive_reason'],
            message: FORM_ERROR_KEYS.choose,
          });
        }
      }),
    { is_sensitive: sensitive, sensitive_reason: '', reauth: EMPTY_REAUTH },
  );
  return (
    <SectionCard aria-labelledby="admin-club-sensitivity-title">
      <h3 id="admin-club-sensitivity-title">{t('title')}</h3>
      <p>{sensitive ? t('currentlySensitive') : t('currentlyOpen')}</p>
      <ApiForm
        id="admin-club-sensitivity"
        form={form}
        labels={{
          is_sensitive: t('isSensitive'),
          sensitive_reason: t('reason'),
          ...reauthLabels,
        }}
        submit={(values) =>
          guard(async () => {
            const { sensitive_reason, ...rest } = values;
            const body = {
              ...rest,
              ...(values.is_sensitive && sensitive_reason ? { sensitive_reason } : {}),
            };
            return okData(await adminSetClubSensitivity(clubId, body));
          })
        }
        onSuccess={onDone}
      >
        <CheckboxField name="is_sensitive" hint={t('isSensitiveHint')} />
        <SelectField
          name="sensitive_reason"
          empty={t('chooseReason')}
          options={SENSITIVE_REASONS.map((value) => ({ value, label: tReasons(value) }))}
        />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
