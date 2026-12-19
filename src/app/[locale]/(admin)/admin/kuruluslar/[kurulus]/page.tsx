import { getFormatter, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { ModerationHistory } from '@/features/admin/moderation/components/moderation-history';
import { OrgAdminActions } from '@/features/admin/orgs/components/org-actions';
import { isOrgMember } from '@/features/admin/orgs/tax-id-review';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { loadClub } from '@/features/club/server/club';
import { CompanyReviewBadges } from '@/features/company/components/company-review-badges';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { orgPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  type adminListModerationActionsResponse,
  getAdminListModerationActionsUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import { getGetOrgUrl, type getOrgResponse } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { AdminListModerationActionsParams } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS, isPanelKind, orgPanelPaths } from '@/lib/routes';

export const generateMetadata = adminTitle('org');

/**
 * Organizasyonun yönetim sayfası (WEB-015): profil özeti (`getOrg`; platform ekibi inceleme bekleyen ve kapalı org'u da
 * görür), kulüpse katalog kaydı (`getClub`: hassas bayrağı), yönetim eylemleri (doğrula, askıya al, moderasyon, hassas
 * bayrak, kapat), şirketse başvurunun inceleme bilgisi (BE-165: vergi kimliği türü, VKN — platform yöneticisine Go tam
 * döndürür, TCKN hiç —, vergi dairesi, e-posta alan adı + `tax_id_valid`/`domain_verified` rozetleri) ve moderasyon geçmişi (yalnız moderasyon rolünde; Go 403 verirse bölüm yazılmaz). Profil/katalog
 * düzenleme ve üniversite temsilcisi daveti org panelinin kendi sayfalarındadır (platform yöneticisine açık).
 *
 * Vergi kimliği incelemesi (BE-206, BE-208; WEB-091): `getOrg` ETag'iyle okunur (karar uçları `If-Match` ister); karar
 * bekleyen yeni kimliğin zamanı ve retten sonra şirkete gösterilen gerekçe şirket bölümünde. Taraf ipucu oturumdaki
 * üyeliklerden (`getMe.memberships`, istek başına tek okuma).
 *
 * Askıdaki kuruluşta askı zamanı ve kuruluşa gösterilen gerekçe (`suspended_at`, `suspension_reason`; BE-252, WEB-134).
 * Go ikisini yalnız platform yöneticisine gönderir; destek ve moderatörde satır yok.
 */
export default async function Page({ params }: AdminRouteParams<{ kurulus: string }>) {
  const ctx = await openAdminPage(params);
  const { kurulus } = await params;
  if (!isUuid(kurulus)) notFound();
  return guardAdminPage(async () => {
    const history: AdminListModerationActionsParams = { target_type: 'org', target_id: kurulus };
    const [t, tKinds, tStatus, format, { data: org, etag }, me] = await Promise.all([
      getTranslations('admin.orgs.detail'),
      getTranslations('admin.orgKinds'),
      getTranslations('admin.orgStatuses'),
      getFormatter(),
      fetchMineVersioned<getOrgResponse>(getGetOrgUrl(kurulus)),
      getCurrentUser(),
    ]);
    const when = (iso: string) =>
      format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
    const reviewSince = org.company?.tax_id_review_requested_at;
    const rejectedAt = org.company?.tax_id_rejected_at;
    const [club, moderation] = await Promise.all([
      org.kind === 'club' ? loadClub(kurulus) : null,
      canHint(ctx.roles, 'moderation')
        ? fetchMine<adminListModerationActionsResponse>(
            getAdminListModerationActionsUrl({ ...history, limit: ADMIN_PAGE_SIZE }),
            { missing: [403] },
          )
        : null,
    ]);
    const publicPath = orgPath(org.kind, org.slug);
    const panel = isPanelKind(org.kind) ? orgPanelPaths(org.kind, org.org_id) : undefined;
    return (
      <AdminPage title={org.name} back={{ href: ADMIN_PATHS.orgs, label: t('back') }}>
        <DescriptionList>
          <dt>{t('kind')}</dt>
          <dd>{tKinds.has(org.kind) ? tKinds(org.kind) : org.kind}</dd>
          <dt>{t('status')}</dt>
          <dd>{tStatus.has(org.status) ? tStatus(org.status) : org.status}</dd>
          {org.suspended_at ? (
            <>
              <dt>{t('suspendedAt')}</dt>
              <dd>{when(org.suspended_at)}</dd>
            </>
          ) : null}
          {org.suspension_reason ? (
            <>
              <dt>{t('suspensionReason')}</dt>
              <dd dir="auto" className="break-words whitespace-pre-line">
                {org.suspension_reason}
              </dd>
            </>
          ) : null}
          <dt>{t('verified')}</dt>
          <dd>{org.verified ? t('yes') : t('no')}</dd>
          <dt>{t('slug')}</dt>
          <dd>
            <code>{org.slug}</code>
          </dd>
          {org.city ? (
            <>
              <dt>{t('city')}</dt>
              <dd>{org.city}</dd>
            </>
          ) : null}
          {club ? (
            <>
              <dt>{t('clubSensitive')}</dt>
              <dd>{club.data.membership_private ? t('yes') : t('no')}</dd>
              <dt>{t('clubClaimed')}</dt>
              <dd>{club.data.claim_status === 'claimed' ? t('yes') : t('no')}</dd>
              <dt>{t('university')}</dt>
              <dd>{club.data.university.name}</dd>
            </>
          ) : null}
        </DescriptionList>
        {org.company ? (
          <SectionCard aria-labelledby="admin-org-company-title">
            <h2 id="admin-org-company-title">{t('company.title')}</h2>
            <CompanyReviewBadges
              taxIdValid={org.company.tax_id_valid}
              domainVerified={org.company.domain_verified}
            />
            <DescriptionList>
              <dt>{t('company.taxId')}</dt>
              <dd>
                {org.company.tax_id_kind === 'tckn'
                  ? t('company.tcknOnFile')
                  : org.company.tax_id_kind === 'vkn'
                    ? t('company.vkn', { taxNo: org.company.tax_no ?? '' })
                    : t('company.none')}
              </dd>
              <dt>{t('company.taxOffice')}</dt>
              <dd>{org.company.tax_office ?? t('company.none')}</dd>
              <dt>{t('company.emailDomain')}</dt>
              <dd>{org.company.email_domain ?? t('company.none')}</dd>
              {reviewSince ? (
                <>
                  <dt>{t('company.taxIdReview')}</dt>
                  <dd>{t('company.taxIdReviewSince', { date: when(reviewSince) })}</dd>
                </>
              ) : null}
              {rejectedAt ? (
                <>
                  <dt>{t('company.taxIdRejected')}</dt>
                  <dd>{t('company.taxIdRejectedAt', { date: when(rejectedAt) })}</dd>
                </>
              ) : null}
              {rejectedAt && org.company.tax_id_rejection_reason ? (
                <>
                  <dt>{t('company.taxIdRejectionReason')}</dt>
                  <dd dir="auto">{org.company.tax_id_rejection_reason}</dd>
                </>
              ) : null}
            </DescriptionList>
            {rejectedAt ? <p>{t('company.taxIdRejectionNote')}</p> : null}
          </SectionCard>
        ) : null}
        <LinkList>
          {panel ? (
            <li>
              <Link href={panel.profile}>{t('panelProfile')}</Link>
            </li>
          ) : null}
          {panel && org.kind === 'university' ? (
            <li>
              <Link href={panel.invitations}>{t('panelInvitations')}</Link>
            </li>
          ) : null}
          {panel ? (
            <li>
              <Link href={ADMIN_PATHS.finance.org(org.org_id)}>{t('finance')}</Link>
            </li>
          ) : null}
          {publicPath && org.status === 'active' ? (
            <li>
              <Link href={publicPath}>{t('publicPage')}</Link>
            </li>
          ) : null}
        </LinkList>
        <OrgAdminActions
          org={org}
          sensitive={club ? club.data.membership_private : undefined}
          roles={ctx.roles}
          reauth={ctx.reauth}
          taxIdReview={
            reviewSince
              ? {
                  requestedAt: reviewSince,
                  etag,
                  party: isOrgMember(me.memberships, org.org_id),
                }
              : undefined
          }
        />
        {moderation ? (
          <SectionCard aria-labelledby="admin-org-history-title">
            <h2 id="admin-org-history-title">{t('history')}</h2>
            <ModerationHistory params={history} first={moderation} me={ctx.userId} />
          </SectionCard>
        ) : null}
      </AdminPage>
    );
  });
}
