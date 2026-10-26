'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ReasonAction } from '@/components/actions/reason-action';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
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

import { accountActionHint, openedRequest } from '../../four-eyes';
import { canHint } from '../../roles';

/**
 * Hesap işlemleri (03 §5.1): askıya al / kaldır (`identity.user.suspend`, pad), bütün oturumları kapat
 * (`identity.user.revoke_sessions`, destek + pad), TOTP'yi sıfırla (`identity.user.reset_mfa`, pad · R · k2). Her biri
 * gerekçe ister (denetim kaydı). Düğmeler rol ipucuna göre; karar Go'da.
 *
 * **Dört göz (06 H-47):** hedef ayrıcalıklı rol (platform/finans yöneticisi, talent denetçisi) taşıyorsa ilk çağrı
 * işlemi yapmaz, 24 saatlik istek açar (202); farklı bir platform yöneticisi aynı işlemi bu sayfadan yaparak onaylar.
 * İsteği açanın ikinci çağrısı Go'da 403 `authz.four_eyes_violation`: bu oturumda açtığın isteğin düğmesi gizlenir ve
 * kimin beklediği yazılır. (Başkasının açtığı isteği Go hesap özetinde göstermiyor: BE önerisi.) Kendi hesabında
 * işlem yok. MFA sıfırlama geri alınamaz: açık onay kapısı + yeniden doğrulama kanıtı.
 */
type Opened = Partial<Record<AccountActionDTOAction, AccountActionDTO>>;

export function UserAccountActions({
  user,
  me,
  roles,
  reauth,
}: {
  /** Yalnız eylemlerin gördüğü alanlar (istemciye kişisel veri taşınmaz). */
  user: Pick<AdminUserDTO, 'user_id' | 'status' | 'mfa_enabled' | 'platform_roles'>;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.users.actions');
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>({});
  const [done, setDone] = useState<string>();
  const hint = accountActionHint(user, me);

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
    <section aria-labelledby="admin-user-actions-title">
      <h2 id="admin-user-actions-title">{t('title')}</h2>
      {hint.privileged ? <p>{t('fourEyes')}</p> : null}
      <p role="status">{done}</p>
      {Object.values(opened).map((request) => (
        <OpenedRequest key={request.request_id} request={request} />
      ))}
      {canSuspend && user.status !== 'suspended' && user.status !== 'erased' && !opened.suspend ? (
        <ReasonAction
          id="admin-user-suspend"
          label={t('suspend')}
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
      {canHint(roles, 'userRevokeSessions') && !opened.revoke_sessions ? (
        <ReasonAction
          id="admin-user-revoke-sessions"
          label={t('revokeSessions')}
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
      {canHint(roles, 'userResetMfa') && user.mfa_enabled && !opened.reset_mfa ? (
        <ResetMfa
          userId={user.user_id}
          reauth={reauth}
          onDone={(request) => settle('reset_mfa', request)}
        />
      ) : null}
    </section>
  );
}

/** Bu oturumda açılan dört göz isteği: onay başka bir platform yöneticisinde. */
function OpenedRequest({ request }: { request: AccountActionDTO }) {
  const t = useTranslations('admin.users.actions');
  const format = useFormatter();
  return (
    <p role="status">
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

const B = AdminResetUserMfaBody.shape;

function ResetMfa({
  userId,
  reauth,
  onDone,
}: {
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
    <section aria-labelledby="admin-user-reset-mfa-title">
      <h3 id="admin-user-reset-mfa-title">{t('resetMfa')}</h3>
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
          <SubmitButton>{t('resetMfa')}</SubmitButton>
        </ApiForm>
      </AcknowledgeGate>
    </section>
  );
}
