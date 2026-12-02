import { getLocale, getTranslations } from 'next-intl/server';

import { LinkTabs } from '@/components/ui/link-tabs';
import { PageHeader } from '@/components/ui/page-header';
import { IngestStrip } from '@/features/admin/ingest/components/ingest-strip';
import { SourceHeaderActions } from '@/features/admin/ingest/components/source-header-actions';
import { SourcePanel } from '@/features/admin/ingest/components/source-panel';
import { SourceTable } from '@/features/admin/ingest/components/source-table';
import { HEALTH_TABS, SELECTED_PARAM } from '@/features/admin/ingest/list';
import { readStripSummary } from '@/features/admin/ingest/server/summary';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, idParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import {
  type adminGetIngestSourceResponse,
  type adminListIngestSourcesResponse,
  getAdminGetIngestSourceUrl,
  getAdminListIngestSourcesUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListIngestSourcesParams } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestSources');

/**
 * Kaynaklar (07 §4.3 PL + §4.5 YP, §8.1 WEB-101; `adminListIngestSources`, pad): durum sekmeleri Tümü · Hata · Sessiz ·
 * Duraklatıldı (`?durum=failing|silent|paused`, BE-231 `health`; sayaçlar özetin `sources`'ı), tablo, satır → yan
 * panel (`?secili=<uuid>`: `adminGetIngestSource`, son 20 çekim). "Kaynak ekle" yan panelde, `⋯` "Pilot üniversite
 * ekle". Üstte maliyet ve tazelik şeridi. Üniversite adları public dizinden.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const health = enumParam(search, STATUS_PARAM, HEALTH_TABS);
    const selectedId = idParam(search, SELECTED_PARAM);
    const query: AdminListIngestSourcesParams = health ? { health } : {};
    const listQuery: Record<string, string> = health ? { [STATUS_PARAM]: health } : {};
    const locale = (await getLocale()) as Locale;
    const [t, first, summary, universities, selected] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListIngestSourcesResponse>(
        getAdminListIngestSourcesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      readStripSummary(),
      loadUniversityCatalog(locale),
      selectedId
        ? fetchMine<adminGetIngestSourceResponse>(getAdminGetIngestSourceUrl(selectedId), {
            missing: [404],
          })
        : null,
    ]);
    const options = universities.map((u) => ({ value: u.universityId, label: u.name }));
    const names = Object.fromEntries(universities.map((u) => [u.universityId, u.name]));
    const counts = summary?.sources;
    const tabHref = (value?: string) =>
      value ? `${ADMIN_PATHS.ingestSources}?${STATUS_PARAM}=${value}` : ADMIN_PATHS.ingestSources;
    const empty = health ? (
      <>
        {t('sources.emptyTab')}{' '}
        <Link href={ADMIN_PATHS.ingestSources}>{t('sources.clearFilter')}</Link>
      </>
    ) : (
      t('sources.empty')
    );
    return (
      <main id="main">
        <PageHeader
          title={t('sources.title')}
          count={counts?.total}
          actions={<SourceHeaderActions universities={options} />}
        />
        {summary ? <IngestStrip summary={summary} /> : null}
        <LinkTabs
          label={t('sources.tabs')}
          value={health ?? 'all'}
          items={[
            { value: 'all', href: tabHref(), label: t('all'), count: counts?.total },
            ...HEALTH_TABS.map((value) => ({
              value,
              href: tabHref(value),
              label: t(`health.${value}`),
              count: counts?.[value],
            })),
          ]}
        />
        <SourceTable
          key={JSON.stringify(query)}
          params={query}
          first={first}
          universities={names}
          now={new Date().toISOString()}
          query={listQuery}
          empty={empty}
        />
        {selected ? (
          <SourcePanel
            key={selected.id}
            source={selected}
            closeHref={{ pathname: ADMIN_PATHS.ingestSources, query: listQuery }}
          />
        ) : null}
      </main>
    );
  });
}
