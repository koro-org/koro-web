'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminSetClubSensitivity } from '@/lib/api/generated/endpoints/directory/directory';
import { adminReactivateOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { AdminSetClubSensitivityBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { AdminReactivateOrgBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import { ReasonReauthForm } from '../../components/reason-reauth-form';
import { ToggleSection } from '../../components/toggle-section';
import { ModerateOrgForm } from '../../moderation/components/moderation-forms';
import { canHint } from '../../roles';
import { AdminCloseOrg, ApplicationDecision } from './application-decision';
import { ReviewSection } from './review-section';
import { SuspendOrgForm } from './suspend-org-form';
import { TaxIdReviewDecision } from './tax-id-review';

type Outcome =
  | 'verified'
  | 'suspended'
  | 'reactivated'
  | 'moderated'
  | 'sensitivity'
  | 'taxIdApproved'
  | 'taxIdRejected';

/**
 * Org yönetimi eylemleri (WEB-015; 03 §5.2, §5.3, §5.7). Düğmeler org durumu ve rol ipucuna göre; karar Go'da.
 * - Doğrula (`adminVerifyOrg`, pad): inceleme bekleyen şirket → etkin; reddetmek kapatmaktır.
 * - Vergi kimliği incelemesi (BE-206, BE-208; WEB-091, pad): onaylı şirketin üyesi kimliği değiştirince şirket açık
 *   kalır, karar burada (`TaxIdReviewDecision`: onay ya da gerekçeli ret = askı; `If-Match`, taraf ipucu).
 * - Askıya al (`adminSuspendOrg`, pad · R; `SuspendOrgForm`): kuruluşa gidecek gerekçe + iç not + yeniden doğrulama.
 * - Yeniden etkinleştir (`adminReactivateOrg`, pad · R): iç not + yeniden doğrulama; kuruluşa not gitmez (BE-252).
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
  party,
  taxIdReview,
  children,
  history,
}: {
  /** Sunucuda hazırlanan kuruluş bilgileri ve moderasyon geçmişi. */
  children?: ReactNode;
  history?: ReactNode;
  org: Pick<OrgPublicDTO, 'org_id' | 'kind' | 'status' | 'name'>;
  /** Kulüpse hassas bayrağı (`getClub.membership_private`); kulüp değilse yok. */
  sensitive?: boolean;
  roles: readonly string[];
  reauth: ReauthKind;
  /** Oturumdaki kişi kuruluş üyesiyse bu kuruluşun başvurusunu ve vergi kimliğini değerlendiremez. */
  party: boolean;
  /**
   * Şirketin karar bekleyen yeni vergi kimliği (`company.tax_id_review_requested_at`) ve `getOrg` ETag'i.
   */
  taxIdReview?: { requestedAt: string; etag?: string };
}) {
  const t = useTranslations('admin.orgs.actions');
  const router = useRouter();
  const [outcome, setOutcome] = useState<Outcome>();
  const done = (key: Outcome) => {
    setOutcome(key);
    router.refresh();
  };
  const manage = canHint(roles, 'orgManage');
  const pending = org.status === 'pending_review';
  const review = manage && org.status !== 'closed' ? taxIdReview : undefined;
  const canSetSensitivity =
    canHint(roles, 'clubManage') && org.kind === 'club' && sensitive !== undefined;
  const canClose = manage && !pending && org.status !== 'closed' && org.kind !== 'platform';
  const moderation =
    canHint(roles, 'orgModerate') && org.kind !== 'platform' ? (
      <>
        <p>{t('moderateIntro')}</p>
        <ModerateOrgForm
          id="admin-org-moderate"
          orgId={org.org_id}
          canSuspend={canHint(roles, 'orgSuspendPosting')}
          onDone={() => done('moderated')}
        />
      </>
    ) : null;
  const hasManagementActions =
    review ||
    canSetSensitivity ||
    canClose ||
    (!pending && moderation) ||
    (manage && (org.status === 'active' || org.status === 'suspended'));
  return (
    <>
      {outcome === 'verified' ? (
        <ResultPanel title={t('done.verified')} />
      ) : manage && pending && party ? (
        <Notice role="note">{t('decisionParty')}</Notice>
      ) : manage && pending ? (
        <ApplicationDecision org={org} reauth={reauth} onVerified={() => done('verified')} />
      ) : null}
      {pending ? (
        <div>
          {children}
          {moderation ? (
            <ReviewSection title={t('moderateTitle')}>
              {moderation}
              <p role="status" className="text-sm font-medium text-success empty:mb-0">
                {outcome === 'moderated' ? t('done.moderated') : null}
              </p>
              {history}
            </ReviewSection>
          ) : null}
        </div>
      ) : (
        children
      )}
      {hasManagementActions ? (
        <section aria-labelledby="admin-org-actions-title">
          <h2 id="admin-org-actions-title">{t('title')}</h2>
          <p role="status" className="text-sm font-medium text-success empty:mb-0">
            {outcome && outcome !== 'verified' && !(pending && outcome === 'moderated')
              ? t(`done.${outcome}`)
              : null}
          </p>
          {review ? (
            <TaxIdReviewDecision
              orgId={org.org_id}
              requestedAt={review.requestedAt}
              etag={review.etag}
              party={party}
              reauth={reauth}
              onDone={done}
            />
          ) : null}
          {manage && org.status === 'active' ? (
            <ToggleSection label={t('suspend')} destructive>
              {() => (
                <SuspendOrgForm
                  orgId={org.org_id}
                  reauth={reauth}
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
                  reasonLabel={t('internalNote')}
                  reasonHint={t('reactivateHint')}
                  submitLabel={t('reactivate')}
                  run={async (body, headers) =>
                    okData(await adminReactivateOrg(org.org_id, body, { headers }))
                  }
                  onDone={() => done('reactivated')}
                />
              )}
            </ToggleSection>
          ) : null}
          {!pending && moderation ? (
            <SectionCard aria-labelledby="admin-org-moderate-title">
              <h3 id="admin-org-moderate-title">{t('moderateTitle')}</h3>
              {moderation}
            </SectionCard>
          ) : null}
          {canSetSensitivity ? (
            <SensitivityForm
              clubId={org.org_id}
              sensitive={sensitive}
              reauth={reauth}
              onDone={() => done('sensitivity')}
            />
          ) : null}
          {canClose ? (
            <SectionCard aria-labelledby="admin-org-close-title">
              <h3 id="admin-org-close-title">{t('closeTitle')}</h3>
              <AdminCloseOrg orgId={org.org_id} reauth={reauth} />
            </SectionCard>
          ) : null}
        </section>
      ) : null}
      {pending && moderation ? null : history}
    </>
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
