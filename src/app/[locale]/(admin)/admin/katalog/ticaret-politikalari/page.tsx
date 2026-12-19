import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import {
  CreatePolicyForm,
  PolicyList,
} from '@/features/admin/catalog/components/commerce-policies';
import { SCOPE_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import {
  type adminListCommercePoliciesResponse,
  getAdminListCommercePoliciesUrl,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { AdminListCommercePoliciesScope } from '@/lib/api/generated/model';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('commercePolicies');

const SCOPES = Object.values(AdminListCommercePoliciesScope);

/** Ticaret politikaları (WEB-015; `adminListCommercePolicies`, en yeni başlangıç önce). Kapsam süzgeci adreste. */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const scope = enumParam(search, SCOPE_PARAM, SCOPES);
    const [t, tScopes, list] = await Promise.all([
      getTranslations('admin.policies'),
      getTranslations('admin.policies.scopes'),
      fetchMine<adminListCommercePoliciesResponse>(
        getAdminListCommercePoliciesUrl(scope ? { scope } : {}),
      ),
    ]);
    const canManage = canHint(ctx.roles, 'policyManage');
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('scopeFilter')}
          path={ADMIN_PATHS.commercePolicies}
          name={SCOPE_PARAM}
          current={scope}
          options={[
            { label: t('all') },
            ...SCOPES.map((value) => ({ value, label: tScopes(value) })),
          ]}
        />
        {/* Satıcının ya da parasının yattığı kurumun üyesine 403 → taraf notu (BE-256). */}
        <ProblemAudienceProvider audience="party">
          <PolicyList policies={list.items} reauth={ctx.reauth} canManage={canManage} />
          {canManage ? <CreatePolicyForm reauth={ctx.reauth} /> : null}
        </ProblemAudienceProvider>
      </AdminPage>
    );
  });
}
