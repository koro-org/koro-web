import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import {
  SubprocessorCreateForm,
  SubprocessorList,
} from '@/features/admin/privacy/components/subprocessors';
import { ACTIVE_PARAM, ACTIVE_VALUES, type ActiveValue } from '@/features/admin/privacy/list';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import {
  type adminListSubprocessorsResponse,
  getAdminListSubprocessorsUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('subprocessors');

const ACTIVE = Object.keys(ACTIVE_VALUES) as ActiveValue[];

/** Alt işleyen envanteri (WEB-018; `adminListSubprocessors`: DPO + pad; düzenleme yalnız DPO). Kişi verisi yok. */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const active = enumParam(search, ACTIVE_PARAM, ACTIVE);
    const [t, list] = await Promise.all([
      getTranslations('admin.privacy.subprocessors'),
      fetchMine<adminListSubprocessorsResponse>(
        getAdminListSubprocessorsUrl(active ? { active: ACTIVE_VALUES[active] } : {}),
      ),
    ]);
    const canManage = canHint(ctx.roles, 'subprocessorManage');
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('activeFilter')}
          path={ADMIN_PATHS.subprocessors}
          name={ACTIVE_PARAM}
          current={active}
          options={[
            { label: t('all') },
            ...ACTIVE.map((value) => ({ value, label: t(`activeValues.${value}`) })),
          ]}
        />
        <SubprocessorList items={list.items} canManage={canManage} />
        {canManage ? <SubprocessorCreateForm /> : null}
      </AdminPage>
    );
  });
}
