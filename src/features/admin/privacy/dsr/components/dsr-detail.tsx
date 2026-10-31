import { useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Link } from '@/i18n/navigation';
import type { DsrAdminDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../../components/actor-ref';
import { DateTime } from '../../../components/date-time';
import { DsrDeadlineText } from '../../components/deadline-text';
import { dsrDeadline } from '../../deadlines';

/**
 * Başvurunun ayrıntısı (sunucu bileşeni; `adminGetDataRequest` önbelleksiz okunur). Başvuranın adı, e-postası,
 * açıklaması ve yanıt yalnız bu sayfada; istemci bileşenine (`DsrActions`) yalnız işlemlerin gördüğü alanlar gider.
 * Hesabı olan başvuranın kimliği yalnız hesap özetine bağlantıdır (ad için ayrı okuma yok).
 */
export function DsrDetail({
  dsr,
  me,
  canReadUsers,
}: {
  dsr: DsrAdminDTO;
  me: string;
  canReadUsers: boolean;
}) {
  const t = useTranslations('admin.privacy.dsr');
  return (
    <SectionCard aria-labelledby="admin-dsr-detail-title">
      <h2 id="admin-dsr-detail-title">{t('detailTitle')}</h2>
      <DescriptionList>
        <dt>{t('type')}</dt>
        <dd>{t(`types.${dsr.type}`)}</dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(dsr.status)}>{t(`statuses.${dsr.status}`)}</Badge>
        </dd>
        <dt>{t('deadline')}</dt>
        <dd>
          <DsrDeadlineText deadline={dsrDeadline(dsr)} dueAt={dsr.due_at} />
        </dd>
        <dt>{t('receivedAt')}</dt>
        <dd>
          <DateTime iso={dsr.received_at} />
        </dd>
        <dt>{t('channel')}</dt>
        <dd>{t(`channels.${dsr.channel}`)}</dd>
        <dt>{t('applicantLabel')}</dt>
        <dd>
          {dsr.user_id ? (
            canReadUsers ? (
              <Link href={ADMIN_PATHS.user(dsr.user_id)}>{t('applicant.accountLink')}</Link>
            ) : (
              t('applicant.account')
            )
          ) : (
            <>
              {dsr.requester_name ? <>{dsr.requester_name} · </> : null}
              {dsr.requester_email}
            </>
          )}
        </dd>
        <dt>{t('identityVerifiedAt')}</dt>
        <dd>
          {dsr.identity_verified_at ? (
            <DateTime iso={dsr.identity_verified_at} />
          ) : (
            t('identityNotVerified')
          )}
        </dd>
        <dt>{t('assignedTo')}</dt>
        <dd>{dsr.assigned_to ? <ActorRef userId={dsr.assigned_to} me={me} /> : t('unassigned')}</dd>
        {dsr.type === 'profiling_access' ? (
          <>
            <dt>{t('firstApprover')}</dt>
            <dd>
              {dsr.first_approver ? <ActorRef userId={dsr.first_approver} me={me} /> : t('notYet')}
            </dd>
            <dt>{t('secondApprover')}</dt>
            <dd>
              {dsr.second_approver ? (
                <ActorRef userId={dsr.second_approver} me={me} />
              ) : (
                t('notYet')
              )}
            </dd>
          </>
        ) : null}
        {dsr.completed_at ? (
          <>
            <dt>{t('completedAt')}</dt>
            <dd>
              <DateTime iso={dsr.completed_at} />
            </dd>
          </>
        ) : null}
      </DescriptionList>
      <h3>{t('details')}</h3>
      <p>{dsr.details || t('noDetails')}</p>
      {dsr.response_summary ? (
        <>
          <h3>{t('responseSummary')}</h3>
          <p>{dsr.response_summary}</p>
        </>
      ) : null}
      {dsr.rejection_reason ? (
        <>
          <h3>{t('rejectionReason')}</h3>
          <p>{dsr.rejection_reason}</p>
        </>
      ) : null}
    </SectionCard>
  );
}
