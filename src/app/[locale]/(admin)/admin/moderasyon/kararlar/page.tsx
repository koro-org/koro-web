import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE, TARGET_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { ModerationHistory } from '@/features/admin/moderation/components/moderation-history';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import {
  type adminListModerationActionsResponse,
  getAdminListModerationActionsUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import {
  type AdminListModerationActionsParams,
  AdminListModerationActionsTargetType,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('moderationActions');

const TARGETS = Object.values(AdminListModerationActionsTargetType);

/** Moderasyon kararları (WEB-015; `adminListModerationActions`, yeni önce). Hedef türü süzgeci adreste. */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const target = enumParam(search, TARGET_PARAM, TARGETS);
    const query: AdminListModerationActionsParams = target ? { target_type: target } : {};
    const [t, tTargets, first] = await Promise.all([
      getTranslations('admin.moderation.history'),
      getTranslations('admin.moderation.targets'),
      fetchMine<adminListModerationActionsResponse>(
        getAdminListModerationActionsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('targetFilter')}
          path={ADMIN_PATHS.moderationActions}
          name={TARGET_PARAM}
          current={target}
          options={[
            { label: t('all') },
            ...TARGETS.map((value) => ({ value, label: tTargets(value) })),
          ]}
        />
        <ModerationHistory key={target ?? ''} params={query} first={first} me={ctx.userId} />
      </AdminPage>
    );
  });
}
