'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminApprovePlatformRole,
  adminListPlatformRoles,
  adminRevokePlatformRole,
} from '@/lib/api/generated/endpoints/identity/identity';
import type {
  AdminListPlatformRolesParams,
  PlatformRoleAssignmentDTO,
  PlatformRoleList,
} from '@/lib/api/generated/model';
import {
  AdminApprovePlatformRoleBody,
  AdminRevokePlatformRoleBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../components/actor-ref';
import { PlatformRoleName } from '../../components/platform-role-name';
import { ToggleSection } from '../../components/toggle-section';
import { roleNeedsSecondEye, type RoleStep, roleRowHint } from '../../four-eyes';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Platform rol atamaları (`adminListPlatformRoles`; 03 §5.1: liste DPO + pad, işlem yalnız pad · R · k3). **Dört göz
 * (06 H-17):** platform/finans yöneticisi ve talent denetçisi rolü bir yöneticinin isteğiyle `pending` olur, başka bir
 * yönetici onaylayınca yürürlüğe girer; geri alma da iki adımlı (`revoke_pending` → ikinci yöneticinin geri alması).
 * Moderatör, destek ve DPO tek adımda. Satır kimin başlattığını ve kimi beklediğini gösterir; **kendi başlattığın isteğin
 * onay düğmesi ve kendi rolünün düğmeleri gösterilmez** (`roleRowHint`; ayrılığı Go zorlar: 403
 * `authz.four_eyes_violation`). Her adım gerekçe (onay hariç) ve yeniden doğrulama kanıtı ister; başarıda liste sunucuda
 * yeniden okunur. Rol verilince/alınınca kişinin oturumları kapanır (Go).
 */
export function PlatformRoleListView({
  params,
  first,
  me,
  canManage,
  reauth,
}: {
  params: AdminListPlatformRolesParams;
  first: PlatformRoleList;
  me: string;
  canManage: boolean;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.platformRoles');
  const tRoles = useTranslations('admin.roles');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<PlatformRoleAssignmentDTO>(first, (cursor) =>
    adminListPlatformRoles({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((a) => (
          <CardListItem key={a.assignment_id}>
            <Assignment
              assignment={a}
              me={me}
              canManage={canManage}
              reauth={reauth}
              onDone={(result) => {
                setNotice(t(`results.${result.status}`, { role: tRoles(result.role) }));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function Assignment({
  assignment: a,
  me,
  canManage,
  reauth,
  onDone,
}: {
  assignment: PlatformRoleAssignmentDTO;
  me: string;
  canManage: boolean;
  reauth: ReauthKind;
  onDone: (result: PlatformRoleAssignmentDTO) => void;
}) {
  const t = useTranslations('admin.platformRoles');
  const format = useFormatter();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const hint = roleRowHint(a, me);
  const titleId = `role-${a.assignment_id}`;
  const name = [a.user.first_name, a.user.last_name].filter(Boolean).join(' ') || t('noName');
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>
        <Link href={ADMIN_PATHS.user(a.user.user_id)}>{name}</Link> ·{' '}
        <PlatformRoleName role={a.role} />
      </h2>
      <DescriptionList>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(a.status)}>{t(`statuses.${a.status}`)}</Badge>
        </dd>
        <dt>{t('requested')}</dt>
        <dd>
          <ActorRef userId={a.requested_by} me={me} /> · {date(a.requested_at)}
        </dd>
        <dt>{t('reason')}</dt>
        <dd>
          <q>{a.reason}</q>
        </dd>
        {a.approved_by && a.approved_at ? (
          <>
            <dt>{t('approved')}</dt>
            <dd>
              <ActorRef userId={a.approved_by} me={me} /> · {date(a.approved_at)}
            </dd>
          </>
        ) : null}
        {a.revoke_requested_by && a.revoke_requested_at ? (
          <>
            <dt>{t('revokeRequested')}</dt>
            <dd>
              <ActorRef userId={a.revoke_requested_by} me={me} /> · {date(a.revoke_requested_at)}
              {a.revoke_reason ? (
                <>
                  {' · '}
                  <q>{a.revoke_reason}</q>
                </>
              ) : null}
            </dd>
          </>
        ) : null}
        {a.revoked_by && a.revoked_at ? (
          <>
            <dt>{t('revoked')}</dt>
            <dd>
              <ActorRef userId={a.revoked_by} me={me} /> · {date(a.revoked_at)}
            </dd>
          </>
        ) : null}
        {a.rejected_by && a.rejected_at ? (
          <>
            <dt>{t('rejected')}</dt>
            <dd>
              <ActorRef userId={a.rejected_by} me={me} /> · {date(a.rejected_at)}
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {hint.waiting ? (
        <p>
          <Badge variant="warning">{t(`waiting.${hint.waiting}`)}</Badge>
        </p>
      ) : null}
      {canManage
        ? hint.steps.map((step) => (
            <RoleStepAction key={step} step={step} assignment={a} reauth={reauth} onDone={onDone} />
          ))
        : null}
    </article>
  );
}

const REVOKE = AdminRevokePlatformRoleBody.shape;

function RoleStepAction({
  step,
  assignment: a,
  reauth,
  onDone,
}: {
  step: RoleStep;
  assignment: PlatformRoleAssignmentDTO;
  reauth: ReauthKind;
  onDone: (result: PlatformRoleAssignmentDTO) => void;
}) {
  const t = useTranslations('admin.platformRoles');
  // Geri alma isteği ayrıcalıklı rolde ikinci yöneticiyi bekler; diğerlerinde hemen yürürlüğe girer.
  const hint =
    step === 'revoke' && roleNeedsSecondEye(a.role) ? t('steps.revokeTwoStep') : undefined;
  return (
    <ToggleSection label={t(`steps.${step}`)}>
      {(close) => (
        <div role="group" aria-labelledby={`${a.assignment_id}-${step}-title`}>
          <p id={`${a.assignment_id}-${step}-title`} tabIndex={-1} ref={focusOnMount}>
            {t(`steps.${step}`)}
          </p>
          {hint ? <p>{hint}</p> : null}
          {step === 'approve' || step === 'revoke' || step === 'confirmRevoke' ? (
            <p className="text-sm text-muted-foreground">{t('steps.sessionNote')}</p>
          ) : null}
          {step === 'approve' ? (
            <ApproveForm assignmentId={a.assignment_id} reauth={reauth} onDone={onDone} />
          ) : (
            <RevokeForm
              id={`${a.assignment_id}-${step}`}
              assignmentId={a.assignment_id}
              submitLabel={t(`steps.${step}`)}
              reauth={reauth}
              onDone={onDone}
            />
          )}
          <button type="button" onClick={close} className={buttonVariants({ variant: 'outline' })}>
            {t('cancel')}
          </button>
        </div>
      )}
    </ToggleSection>
  );
}

function ApproveForm({
  assignmentId,
  reauth,
  onDone,
}: {
  assignmentId: string;
  reauth: ReauthKind;
  onDone: (result: PlatformRoleAssignmentDTO) => void;
}) {
  const t = useTranslations('admin.platformRoles');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({ reauth: reauthSchema(AdminApprovePlatformRoleBody.shape.reauth, reauth) }),
    { reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={`${assignmentId}-approve`}
      form={form}
      labels={reauthLabels}
      submit={(body) =>
        guard(async () => okData(await adminApprovePlatformRole(assignmentId, body)))
      }
      onSuccess={onDone}
    >
      <ReauthField kind={reauth} />
      <SubmitButton>{t('steps.approve')}</SubmitButton>
    </ApiForm>
  );
}

function RevokeForm({
  id,
  assignmentId,
  submitLabel,
  reauth,
  onDone,
}: {
  id: string;
  assignmentId: string;
  submitLabel: string;
  reauth: ReauthKind;
  onDone: (result: PlatformRoleAssignmentDTO) => void;
}) {
  const t = useTranslations('admin.platformRoles');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({ reason: REVOKE.reason, reauth: reauthSchema(REVOKE.reauth, reauth) }),
    { reason: '', reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ reason: t('stepReason'), ...reauthLabels }}
      submit={(body) =>
        guard(async () => okData(await adminRevokePlatformRole(assignmentId, body)))
      }
      onSuccess={onDone}
    >
      <TextAreaField name="reason" hint={t('stepReasonHint')} rows={3} required />
      <ReauthField kind={reauth} />
      <SubmitButton>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
