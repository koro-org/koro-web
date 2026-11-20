import { getTranslations } from 'next-intl/server';

import { ImportedEventAdminList } from '@/features/admin/ingest/components/imported-event-admin-list';
import { IMPORTED_STATUSES, SOURCE_PARAM } from '@/features/admin/ingest/list';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, idParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListImportedEventsResponse,
  getAdminListImportedEventsUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListImportedEventsParams } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('importedEvents');

/**
 * Toplanan etkinlikler (WEB-092; `adminListImportedEvents`, pad). Durum süzgeci adreste; kaldırma istekleri "gizli"de
 * (kuyruk). Kaynak süzgeci (`?kaynak=<uuid>`) kaynağın ayrıntı sayfasından gelir.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, IMPORTED_STATUSES);
    const sourceId = idParam(search, SOURCE_PARAM);
    const query: AdminListImportedEventsParams = {
      ...(status ? { status } : {}),
      ...(sourceId ? { source_id: sourceId } : {}),
    };
    const [t, first] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListImportedEventsResponse>(
        getAdminListImportedEventsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('events.title')}</h1>
        <p>{t('events.intro')}</p>
        <FilterNav
          label={t('events.statusFilter')}
          path={ADMIN_PATHS.importedEvents}
          name={STATUS_PARAM}
          current={status}
          query={{ [STATUS_PARAM]: status, [SOURCE_PARAM]: sourceId }}
          options={[
            { label: t('all') },
            ...IMPORTED_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <ImportedEventAdminList key={JSON.stringify(query)} params={query} first={first} />
      </main>
    );
  });
}
