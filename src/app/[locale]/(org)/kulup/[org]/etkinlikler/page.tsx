import { getTranslations } from 'next-intl/server';

import { PanelBaslik } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { OrgEventList } from '@/features/events-manage/components/org-event-list';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEventsUrl,
  type listOrgEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { ListOrgEventsStatusItem } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('events');

const STATUSES = Object.values(ListOrgEventsStatusItem);

/**
 * Kulübün etkinlikleri (`listOrgEvents`, taslaklar dahil; WEB-010). Kişisel veri yok: sonraki sayfa imleci URL'de
 * (`?sonraki=`, public listelerle aynı `Pager`).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const cursor = readCursor(search[CURSOR_PARAM]);
    const [t, page] = await Promise.all([
      getTranslations('eventsManage'),
      fetchMine<listOrgEventsResponse>(
        getListOrgEventsUrl(ctx.orgId, {
          limit: ORG_PAGE_SIZE,
          cursor,
          ...(status ? { status: [status] } : {}),
        }),
      ),
    ]);
    return (
      <KurumListeSayfasi>
        <PanelBaslik
          sag={
            <Link className={buttonVariants()} href={ctx.paths.newEvent}>
              {t('list.new')}
            </Link>
          }
        >
          {t('list.title')}
        </PanelBaslik>
        <FilterNav
          label={t('list.statusFilter')}
          path={ctx.paths.events}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('list.allStatuses') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <OrgEventList orgId={ctx.orgId} kind="club" items={page.items} />
        <Pager
          path={ctx.paths.events}
          nextCursor={page.next_cursor}
          query={status ? { [STATUS_PARAM]: status } : {}}
        />
      </KurumListeSayfasi>
    );
  });
}
