'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ReasonAction } from '@/components/actions/reason-action';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { noticeVariants } from '@/components/ui/notice';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminResetUserMfa,
  adminRevokeUserSessions,
  adminSuspendUser,
  adminUnsuspendUser,
} from '@/lib/api/generated/endpoints/identity/identity';
import type {
  AccountActionDTO,
  AccountActionDTOAction,
  AdminUserDTO,
} from '@/lib/api/generated/model';
import {
  AdminResetUserMfaBody,
  AdminRevokeUserSessionsBody,
  AdminSuspendUserBody,
  AdminUnsuspendUserBody,
} from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ActorRef } from '../../components/actor-ref';
import {
  accountActionHint,
  openedRequest,
  type PendingAccountAction,
  pendingAccountActions,
} from '../../four-eyes';
import { canHint } from '../../roles';

/**
 * Hesap işlemleri (03 §5.1): askıya al / kaldır (`identity.user.suspend`, pad), bütün oturumları kapat
 * (`identity.user.revoke_sessions`, destek + pad), iki adımlı doğrulamayı sıfırla (`identity.user.reset_mfa`, pad · R · k2;
 * uygulama ya da SMS adımı açıkken, ikisini birden kapatır; BE-311). Her biri
 * gerekçe ister (denetim kaydı). Düğmeler rol ipucuna göre; karar Go'da.
 *
 * **Dört göz (06 H-47):** hedef ayrıcalıklı rol (platform/finans yöneticisi, talent denetçisi) taşıyorsa ilk çağrı
 * işlemi yapmaz, 24 saatlik istek açar (202); farklı bir platform yöneticisi aynı işlemi bu sayfadan yaparak onaylar.
 * İsteği açanın ikinci çağrısı Go'da 403 `authz.four_eyes_violation`. Açık istekler sayfa açılışında hesap özetinden
 * gelir (`AdminUserDTO.pending_actions`, BE-128): kendi açtığın (bu oturumda ya da önce) isteğin düğmesi gizlenir ve
 * kimin beklediği yazılır; başka bir yöneticinin isteğinde isteyen, zaman ve gerekçe gösterilir, aynı işlemi yapmak
 * onaydır. Kendi hesabında işlem yok. MFA sıfırlama geri alınamaz: açık onay kapısı + yeniden doğrulama kanıtı.
 */
type Opened = Partial<Record<AccountActionDTOAction, AccountActionDTO>>;

export function UserAccountActions({
  user,
  me,
  roles,
  reauth,
}: {
  /** Yalnız eylemlerin gördüğü alanlar (istemciye kişisel veri taşınmaz). */
  user: Pick<
    AdminUserDTO,
    'user_id' | 'status' | 'mfa_enabled' | 'sms_mfa_enabled' | 'platform_roles' | 'pending_actions'
  >;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.users.actions');
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>({});
  const [done, setDone] = useState<string>();
  const hint = accountActionHint(user, me);
  const pending = pendingAccountActions(user.pending_actions, me);
  // Kendi açtığın istekler: sayfa açılışındakiler + bu oturumda açılanlar (düğme gizlenir).
  const own: Opened = { ...ownRequests(pending), ...opened };
  const others = Object.values(pending).filter((request) => !request.own && !own[request.action]);

  if (hint.self) return <p>{t('self')}</p>;

  const settle = (action: AccountActionDTOAction, request: AccountActionDTO | undefined) => {
    if (request) {
      setOpened((o) => ({ ...o, [action]: request }));
      setDone(undefined);
    } else {
      setDone(t(`done.${action}`));
      router.refresh();
    }
  };
  const canSuspend = canHint(roles, 'userSuspend');
  const reasonHint = t('reasonHint');

  return (
    <SectionCard aria-labelledby="admin-user-actions-title">
      <h2 id="admin-user-actions-title">{t('title')}</h2>
      {hint.privileged ? <p>{t('fourEyes')}</p> : null}
      <p role="status" className="text-sm font-medium text-success">
        {done}
      </p>
      {Object.values(own).map((request) => (
        <OpenedRequest key={request.request_id} request={request} />
      ))}
      {others.map((request) => (
        <PendingRequest key={request.request_id} request={request} me={me} />
      ))}
      {canSuspend && user.status !== 'suspended' && user.status !== 'erased' && !own.suspend ? (
        <ReasonAction
          id="admin-user-suspend"
          destructive
          label={
            pending.suspend
              ? t('approveSuspend')
              : hint.privileged
                ? t('requestSuspend')
                : t('suspend')
          }
          field="reason"
          reasonLabel={t('reason')}
          hint={reasonHint}
          schema={AdminSuspendUserBody.shape.reason}
          run={async (reason) => {
            const response = await adminSuspendUser(user.user_id, { reason });
            okData(response);
            return openedRequest(response);
          }}
          onDone={(request) => settle('suspend', request)}
        />
      ) : null}
      {canSuspend && user.status === 'suspended' ? (
        <ReasonAction
          id="admin-user-unsuspend"
          label={t('unsuspend')}
          field="reason"
          reasonLabel={t('reason')}
          hint={reasonHint}
          schema={AdminUnsuspendUserBody.shape.reason}
          run={async (reason) => okData(await adminUnsuspendUser(user.user_id, { reason }))}
          onDone={() => {
            setDone(t('done.unsuspend'));
            router.refresh();
          }}
        />
      ) : null}
      {canHint(roles, 'userRevokeSessions') && !own.revoke_sessions ? (
        <ReasonAction
          id="admin-user-revoke-sessions"
          destructive
          label={
            pending.revoke_sessions
              ? t('approveRevoke')
              : hint.privileged
                ? t('requestRevoke')
                : t('revokeSessions')
          }
          field="reason"
          reasonLabel={t('reason')}
          hint={reasonHint}
          schema={AdminRevokeUserSessionsBody.shape.reason}
          run={async (reason) => {
            const response = await adminRevokeUserSessions(user.user_id, { reason });
            okData(response);
            return openedRequest(response);
          }}
          onDone={(request) => settle('revoke_sessions', request)}
        />
      ) : null}
      {canHint(roles, 'userResetMfa') &&
      (user.mfa_enabled || user.sms_mfa_enabled) &&
      !own.reset_mfa ? (
        <ResetMfa
          label={
            pending.reset_mfa
              ? t('approveReset')
              : hint.privileged
                ? t('requestReset')
                : t('resetMfa')
          }
          userId={user.user_id}
          reauth={reauth}
          onDone={(request) => settle('reset_mfa', request)}
        />
      ) : null}
    </SectionCard>
  );
}

function ownRequests(
  pending: Partial<Record<AccountActionDTOAction, PendingAccountAction>>,
): Opened {
  return Object.fromEntries(Object.entries(pending).filter(([, request]) => request.own));
}

/** Kendi açtığın dört göz isteği (bu oturumda ya da önce): onay başka bir platform yöneticisinde. */
function OpenedRequest({ request }: { request: AccountActionDTO }) {
  const t = useTranslations('admin.users.actions');
  const format = useFormatter();
  return (
    <p role="status" className={noticeVariants({ variant: 'warning', className: 'mb-3' })}>
      {t('opened', {
        action: t(`names.${request.action}`),
        expires: format.dateTime(new Date(request.expires_at), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      })}
    </p>
  );
}

/** Başka bir yöneticinin açtığı istek: isteyen, zaman, gerekçe; aynı işlemi yapmak onaydır (Go ayrılığı zorlar). */
function PendingRequest({ request, me }: { request: AccountActionDTO; me: string }) {
  const t = useTranslations('admin.users.actions');
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div role="status" className={noticeVariants({ variant: 'warning', className: 'mb-3' })}>
      <p className="font-medium">
        {t('pendingOther', {
          action: t(`names.${request.action}`),
          expires: when(request.expires_at),
        })}
      </p>
      <p>
        {t('requestedBy')} <ActorRef userId={request.requested_by} me={me} />
        {' · '}
        <time dateTime={request.requested_at}>{when(request.requested_at)}</time>
      </p>
      <p>
        {t('requestReason')} <q>{request.reason}</q>
      </p>
    </div>
  );
}

const B = AdminResetUserMfaBody.shape;

function ResetMfa({
  label,
  userId,
  reauth,
  onDone,
}: {
  label: string;
  userId: string;
  reauth: ReauthKind;
  onDone: (request: AccountActionDTO | undefined) => void;
}) {
  const t = useTranslations('admin.users.actions');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(z.object({ reason: B.reason, reauth: reauthSchema(B.reauth, reauth) }), {
    reason: '',
    reauth: EMPTY_REAUTH,
  });
  return (
    <SectionCard aria-labelledby="admin-user-reset-mfa-title">
      <h3 id="admin-user-reset-mfa-title">{label}</h3>
      <AcknowledgeGate warning={t('resetMfaWarning')} label={t('resetMfaAck')}>
        <ApiForm
          id="admin-user-reset-mfa"
          form={form}
          labels={{ reason: t('reason'), ...reauthLabels }}
          submit={(body) =>
            guard(async () => {
              const response = await adminResetUserMfa(userId, body);
              okData(response);
              return openedRequest(response);
            })
          }
          onSuccess={(request) => onDone(request)}
        >
          <TextAreaField name="reason" hint={t('reasonHint')} rows={3} required />
          <ReauthField kind={reauth} />
          <SubmitButton>{label}</SubmitButton>
        </ApiForm>
      </AcknowledgeGate>
    </SectionCard>
  );
}
