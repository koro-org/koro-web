'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import { adminUpdateRetentionPolicy } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { RetentionPolicyDTO } from '@/lib/api/generated/model';
import { AdminUpdateRetentionPolicyBody } from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { ToggleSection } from '../../../components/toggle-section';
import { POLICY_PARAM } from '../../list';
import { parsePeriod, policyPatch, policyState } from '../model';

/**
 * Saklama politikaları (`adminListRetentionPolicies`, `adminUpdateRetentionPolicy`; 02 §24.2; DPO günceller ·
 * yeniden doğrulama · `If-Match` = satırın `etag`'i; platform yöneticisi yalnız okur). Her satırda Go'nun söylediği
 * durum: **hukuk onayı** (yoksa yalnız deneme: sayar, silmez), etkinlik ve süpürücü kaydı. Güncelleme formu açık onay
 * kapısının arkasında: onaylı ve etkin politika süresi dolan kaydı geri alınamaz biçimde işler.
 */
export function RetentionPolicies({
  policies,
  reauth,
  canManage,
}: {
  policies: readonly RetentionPolicyDTO[];
  reauth: ReauthKind;
  canManage: boolean;
}) {
  const t = useTranslations('admin.privacy.retention');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {policies.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {policies.map((p) => (
          <CardListItem key={p.code}>
            <Policy
              policy={p}
              reauth={reauth}
              canManage={canManage}
              onUpdated={() => {
                setNotice(t('updated', { code: p.code }));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

export function PeriodText({ period }: { period: string }) {
  const t = useTranslations('admin.privacy.retention.periods');
  const parts = parsePeriod(period);
  if (!parts) return <code>{period}</code>;
  const units = (['years', 'months', 'days', 'hours'] as const).filter((u) => parts[u] > 0);
  if (units.length === 0) return <>{t('zero')}</>;
  return <>{units.map((u) => t(u, { count: parts[u] })).join(' ')}</>;
}

function Policy({
  policy: p,
  reauth,
  canManage,
  onUpdated,
}: {
  policy: RetentionPolicyDTO;
  reauth: ReauthKind;
  canManage: boolean;
  onUpdated: () => void;
}) {
  const t = useTranslations('admin.privacy.retention');
  const state = policyState(p);
  const version = useEtagVersion(p.etag);
  return (
    <article aria-labelledby={`policy-${p.code}`}>
      <h2 id={`policy-${p.code}`}>
        <code>{p.code}</code> · {t(`states.${state}`)}
      </h2>
      <p>{p.description_tr}</p>
      <DescriptionList>
        <dt>{t('target')}</dt>
        <dd>
          <code>{p.target}</code> ({p.owner_module})
        </dd>
        <dt>{t('period')}</dt>
        <dd>
          <PeriodText period={p.period} /> · {t('anchor')} <code>{p.anchor}</code>
        </dd>
        <dt>{t('method')}</dt>
        <dd>{t(`methods.${p.method}`)}</dd>
        <dt>{t('legalBasis')}</dt>
        <dd>{p.legal_basis}</dd>
        <dt>{t('legalApproval')}</dt>
        <dd>
          {p.legal_approved ? t('approved', { ref: p.approved_ref ?? '' }) : t('notApproved')}
        </dd>
        <dt>{t('sweeper')}</dt>
        <dd>{p.sweeper_registered ? t('sweeperRegistered') : t('sweeperMissing')}</dd>
        <dt>{t('updatedAt')}</dt>
        <dd>
          <DateTime iso={p.updated_at} />
        </dd>
      </DescriptionList>
      <LinkRow>
        <Link href={{ pathname: ADMIN_PATHS.destructionLogs, query: { [POLICY_PARAM]: p.code } }}>
          {t('logsLink')}
        </Link>
      </LinkRow>
      {canManage ? (
        <Fragment key={version.generation}>
          <StaleNotice stale={version.stale} />
          <ToggleSection label={t('edit')}>
            {(close) => (
              <AcknowledgeGate warning={t('editWarning')} label={t('editAck')}>
                <PolicyForm
                  policy={p}
                  reauth={reauth}
                  version={version}
                  onCancel={close}
                  onDone={() => {
                    close();
                    onUpdated();
                  }}
                />
              </AcknowledgeGate>
            )}
          </ToggleSection>
        </Fragment>
      ) : null}
    </article>
  );
}

const B = AdminUpdateRetentionPolicyBody.shape;
const METHODS = B.method.unwrap().options;

/** "Hukuk onaylı" işaretliyken referans zorunlu (Go: onay referansıyla yazılır, 02 §16.2 CHECK). */
function policySchema(reauth: ReauthKind) {
  return z
    .object({
      period: filled(B.period.unwrap()),
      method: B.method.unwrap(),
      enabled: z.boolean(),
      legal_approved: z.boolean(),
      approved_ref: blankAsUndefined(B.approved_ref),
      reauth: reauthSchema(B.reauth, reauth),
    })
    .superRefine((value, ctx) => {
      if (value.legal_approved && !value.approved_ref) {
        ctx.addIssue({ code: 'custom', path: ['approved_ref'], message: FORM_ERROR_KEYS.required });
      }
    });
}

function PolicyForm({
  policy: p,
  reauth,
  version,
  onCancel,
  onDone,
}: {
  policy: RetentionPolicyDTO;
  reauth: ReauthKind;
  version: EtagVersion;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.retention');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(policySchema(reauth), {
    period: p.period,
    method: p.method,
    enabled: p.enabled,
    legal_approved: p.legal_approved,
    approved_ref: p.approved_ref ?? '',
    reauth: EMPTY_REAUTH,
  });
  return (
    <ApiForm
      id={`policy-edit-${p.code}`}
      form={form}
      labels={{
        period: t('period'),
        method: t('method'),
        enabled: t('enabled'),
        legal_approved: t('legalApproved'),
        approved_ref: t('approvedRef'),
        ...reauthLabels,
      }}
      submit={(values) =>
        guard(async () => {
          const body = {
            ...policyPatch(values, form.formState.dirtyFields),
            reauth: values.reauth,
          };
          return okData(
            await version.send((headers) => adminUpdateRetentionPolicy(p.code, body, { headers })),
          );
        })
      }
      onSuccess={onDone}
    >
      <TextField name="period" hint={t('periodHint')} spellCheck={false} required />
      <SelectField
        name="method"
        options={METHODS.map((value) => ({ value, label: t(`methods.${value}`) }))}
        required
      />
      <CheckboxField name="enabled" hint={t('enabledHint')} />
      <CheckboxField name="legal_approved" hint={t('legalApprovedHint')} />
      <TextField name="approved_ref" hint={t('approvedRefHint')} autoComplete="off" />
      <ReauthField kind={reauth} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}
