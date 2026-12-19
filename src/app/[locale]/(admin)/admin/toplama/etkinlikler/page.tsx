import { getTranslations } from 'next-intl/server';

import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { IngestStrip } from '@/features/admin/ingest/components/ingest-strip';
import { QueueTabs } from '@/features/admin/ingest/components/queue-tabs';
import { ReviewQueue } from '@/features/admin/ingest/components/review-queue';
import {
  DEFAULT_QUEUE_STATUS,
  QUEUE_STATUSES,
  queueTabHref,
  SELECTED_PARAM,
  SOURCE_PARAM,
} from '@/features/admin/ingest/list';
import { readStripSummary } from '@/features/admin/ingest/server/summary';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, idParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListImportedEventsResponse,
  getAdminListImportedEventsUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListImportedEventsParams } from '@/lib/api/generated/model';

export const generateMetadata = adminTitle('importedEvents');

/**
 * Onay kuyruğu (07 §4.6 KU, §8.1 WEB-101; Q-82, BE-233): toplanan etkinlikler durum sekmeleriyle, varsayılan sekme
 * "Onay bekleyen" (`pending_review`: en eski önce). Üstte maliyet ve tazelik şeridi (BE-231). Seçili kayıt
 * `?secili=<uuid>`, kaynak süzgeci `?kaynak=<uuid>` (kaynağın panelinden). Birincil eylem "İncelemeye başla": ilk kaydı
 * açar.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, QUEUE_STATUSES) ?? DEFAULT_QUEUE_STATUS;
    const sourceId = idParam(search, SOURCE_PARAM);
    const selectedId = idParam(search, SELECTED_PARAM);
    const query: AdminListImportedEventsParams = {
      status,
      ...(sourceId ? { source_id: sourceId } : {}),
    };
    const [t, first, summary] = await Promise.all([
      getTranslations('admin.ingest.queue'),
      fetchMine<adminListImportedEventsResponse>(
        getAdminListImportedEventsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      readStripSummary(),
    ]);
    const firstId = first.items[0]?.id;
    const start = firstId && !selectedId ? queueTabHref(status, sourceId) : undefined;
    return (
      <AdminPage
        wide
        title={t('title')}
        actions={
          start && firstId ? (
            <Link
              href={{ ...start, query: { ...start.query, [SELECTED_PARAM]: firstId } }}
              className={buttonVariants()}
            >
              {t('start')}
            </Link>
          ) : undefined
        }
      >
        {summary ? <IngestStrip summary={summary} /> : null}
        <QueueTabs value={status} pending={summary?.pending_review} sourceId={sourceId} />
        {sourceId ? (
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            {t('sourceFilter')}{' '}
            <Link className={baglantiClassName} href={queueTabHref(status)}>
              {t('clearFilter')}
            </Link>
          </p>
        ) : null}
        <ReviewQueue
          key={JSON.stringify([query, selectedId])}
          status={status}
          sourceId={sourceId}
          sourceCount={summary?.sources.total}
          first={first}
          selectedId={selectedId}
        />
      </AdminPage>
    );
  });
}
