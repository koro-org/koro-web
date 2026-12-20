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
import { ReviewSection } from '@/features/admin/orgs/components/review-section';
import { isOrgMember } from '@/features/admin/orgs/tax-id-review';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { loadClub } from '@/features/club/server/club';
import { CompanyReviewBadges } from '@/features/company/components/company-review-badges';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { roleHint, showsManagement } from '@/features/org/roles';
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
    const memberRole = roleHint(me.memberships, org.org_id);
    const showProfile =
      canHint(ctx.roles, 'orgManage') ||
      (isPanelKind(org.kind) && memberRole !== undefined && showsManagement(org.kind, memberRole));
    const pending = org.status === 'pending_review';
    const kind = tKinds.has(org.kind) ? tKinds(org.kind) : org.kind;
    const status = tStatus.has(org.status) ? tStatus(org.status) : org.status;
    // Şirketin genel profili herkese dönebilir. İnceleme bilgileri yoksa "Yok" diye yorumlama.
    const company =
      org.company &&
      (org.company.tax_id_valid !== undefined ||
        org.company.domain_verified !== undefined ||
        org.company.tax_id_kind ||
        org.company.tax_office ||
        org.company.email_domain ||
        reviewSince ||
        rejectedAt)
        ? org.company
        : undefined;
    const taxId =
      company?.tax_id_kind === 'tckn'
        ? t('company.tcknOnFile')
        : company?.tax_id_kind === 'vkn'
          ? t('company.vkn', { taxNo: company.tax_no ?? '' })
          : t('company.none');
    const finance =
      panel && canHint(ctx.roles, org.kind === 'company' ? 'entitlementManage' : 'payeeManage') ? (
        <li>
          <Link href={ADMIN_PATHS.finance.org(org.org_id)}>{t('finance')}</Link>
        </li>
      ) : null;
    const profile = (
      <>
        <DescriptionList>
          <dt>{t('kind')}</dt>
          <dd>{kind}</dd>
          {!pending ? (
            <>
              <dt>{t('status')}</dt>
              <dd>{status}</dd>
            </>
          ) : null}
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
          {pending && company ? (
            <>
              <dt>{t('company.taxOffice')}</dt>
              <dd>{company.tax_office ?? t('company.none')}</dd>
            </>
          ) : null}
        </DescriptionList>
        {!pending && company ? (
          <SectionCard aria-labelledby="admin-org-company-title">
            <h2 id="admin-org-company-title">{t('company.title')}</h2>
            <CompanyReviewBadges
              taxIdValid={company.tax_id_valid}
              domainVerified={company.domain_verified}
            />
            <DescriptionList>
              <dt>{t('company.taxId')}</dt>
              <dd>{taxId}</dd>
              <dt>{t('company.taxOffice')}</dt>
              <dd>{company.tax_office ?? t('company.none')}</dd>
              <dt>{t('company.emailDomain')}</dt>
              <dd>{company.email_domain ?? t('company.none')}</dd>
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
              {rejectedAt && company.tax_id_rejection_reason ? (
                <>
                  <dt>{t('company.taxIdRejectionReason')}</dt>
                  <dd dir="auto">{company.tax_id_rejection_reason}</dd>
                </>
              ) : null}
            </DescriptionList>
            {rejectedAt ? <p>{t('company.taxIdRejectionNote')}</p> : null}
          </SectionCard>
        ) : null}
        <LinkList className="empty:hidden">
          {panel && showProfile ? (
            <li>
              <Link href={panel.profile}>{t('panelProfile')}</Link>
            </li>
          ) : null}
          {panel && org.kind === 'university' && showProfile ? (
            <li>
              <Link href={panel.invitations}>{t('panelInvitations')}</Link>
            </li>
          ) : null}
          {!pending ? finance : null}
          {publicPath && org.status === 'active' ? (
            <li>
              <Link href={publicPath}>{t('publicPage')}</Link>
            </li>
          ) : null}
        </LinkList>
      </>
    );
    return (
      <AdminPage
        wide={pending}
        title={org.name}
        summary={
          pending
            ? [org.company ? t('company.title') : kind, org.city].filter(Boolean).join(' · ')
            : undefined
        }
        back={{ href: ADMIN_PATHS.orgs, label: t('back') }}
      >
        {pending ? (
          <dl className="grid gap-2 rounded-2xl bg-muted px-4 py-3 sm:grid-cols-3 sm:gap-5 sm:px-7 sm:py-6 [&_dt]:text-muted-foreground [&_dd]:mt-1 [&_dd]:font-semibold">
            <div className="flex items-baseline justify-between gap-2 sm:block">
              <dt>{t('status')}</dt>
              <dd className="text-base">{status}</dd>
            </div>
            {company ? (
              <>
                <div>
                  <dt>{t('company.taxId')}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <span>{taxId}</span>
                    <CompanyReviewBadges taxIdValid={company.tax_id_valid} />
                  </dd>
                </div>
                <div>
                  <dt>{t('company.emailDomain')}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <span>{company.email_domain ?? t('company.none')}</span>
                    <CompanyReviewBadges domainVerified={company.domain_verified} />
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        ) : null}
        <OrgAdminActions
          key={org.org_id}
          org={{ org_id: org.org_id, kind: org.kind, name: org.name, status: org.status }}
          sensitive={club ? club.data.membership_private : undefined}
          roles={ctx.roles}
          reauth={ctx.reauth}
          party={isOrgMember(me.memberships, org.org_id)}
          taxIdReview={reviewSince ? { requestedAt: reviewSince, etag } : undefined}
          history={
            moderation ? (
              <SectionCard aria-labelledby="admin-org-history-title">
                <h2 id="admin-org-history-title">{t('history')}</h2>
                <ModerationHistory params={history} first={moderation} me={ctx.userId} />
              </SectionCard>
            ) : null
          }
        >
          {pending ? (
            <>
              <ReviewSection title={t('profile')}>{profile}</ReviewSection>
              {finance ? (
                <ReviewSection title={t('financeTitle')}>
                  <LinkList>{finance}</LinkList>
                </ReviewSection>
              ) : null}
            </>
          ) : (
            profile
          )}
        </OrgAdminActions>
      </AdminPage>
    );
  });
}
