import { getTranslations } from 'next-intl/server';

import { CompanyDangerZone } from '@/features/company/components/company-danger-zone';
import { CompanyDetailsForm } from '@/features/company/components/company-details-form';
import { fetchMine } from '@/features/me/server/fetch';
import { OrgProfileEditor } from '@/features/org/components/org-profile-editor';
import { dangerActions } from '@/features/org/roles';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { publicMediaUrl } from '@/features/public/media';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { listOrgMembersQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('profile');

/**
 * Şirket profili (WEB-013): org profili + logo (WEB-010 `OrgProfileEditor`), şirket alanları (`CompanyDetailsForm`;
 * editörün ek alan yuvasında, aynı `getOrg` ETag'iyle; WEB-016) ve tehlikeli bölge (sahiplik devri + kapatma; açık onay + yeniden doğrulama). Devir
 * adayları org'un etkin `company_admin`'leri (`listOrgMembers`; yalnız devir gösterilecekse okunur, Go yine denetler).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const showTransfer = dangerActions('company', ctx.role, ctx.platformAdmin).transfer;
    const [t, admins] = await Promise.all([
      getTranslations('company.profile'),
      showTransfer
        ? fetchMine<listOrgMembersResponse>(
            getListOrgMembersUrl(ctx.orgId, {
              role: 'company_admin',
              status: 'active',
              limit: listOrgMembersQueryLimitMax,
            }),
            { missing: [403] },
          )
        : null,
    ]);
    const logoUrl = publicMediaUrl(ctx.org.logo_public_url, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
    const candidates = (admins?.items ?? []).map((m) => ({
      userId: m.user.user_id,
      name: `${m.user.first_name} ${m.user.last_name}`,
    }));
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <OrgProfileEditor
          orgId={ctx.orgId}
          org={{
            name: ctx.org.name,
            description: ctx.org.description,
            city: ctx.org.city,
            website_url: ctx.org.website_url,
          }}
          logoUrl={logoUrl}
          etag={ctx.etag}
        >
          <CompanyDetailsForm
            orgId={ctx.orgId}
            mfaEnabled={ctx.mfaEnabled}
            platformAdmin={ctx.platformAdmin}
            company={{
              sector_code: ctx.org.company?.sector_code,
              size_band: ctx.org.company?.size_band,
              hq_city: ctx.org.company?.hq_city,
              email_domain: ctx.org.company?.email_domain,
              domain_verified_at: ctx.org.company?.domain_verified_at,
              domain_verified: ctx.org.company?.domain_verified,
              tax_id_kind: ctx.org.company?.tax_id_kind,
              tax_no: ctx.org.company?.tax_no,
              tax_office: ctx.org.company?.tax_office,
              tax_id_valid: ctx.org.company?.tax_id_valid,
            }}
          />
        </OrgProfileEditor>
        <CompanyDangerZone ctx={ctx} candidates={candidates} />
      </main>
    );
  });
}
