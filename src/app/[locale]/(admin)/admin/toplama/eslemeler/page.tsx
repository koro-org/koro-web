import { getLocale, getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { IngestStrip } from '@/features/admin/ingest/components/ingest-strip';
import { MatchList } from '@/features/admin/ingest/components/match-list';
import { SocialImportAction } from '@/features/admin/ingest/components/social-import-form';
import { SourceTabs } from '@/features/admin/ingest/components/source-tabs';
import { MATCH_REFUSED, matchQuery } from '@/features/admin/ingest/list';
import { readStripSummary } from '@/features/admin/ingest/server/summary';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';
import {
  type adminListIngestSourcesResponse,
  getAdminListIngestSourcesUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestMatches');

/**
 * Kaynaklar'ın "Eşleme" sekmesi (WEB-147; BE-223, BE-273 `adminListIngestSources`, pad): kulüple eşlemesi onay bekleyen
 * hesaplar ve kararları; reddedilenler `?durum=refused`. Başlıkta toplu CSV içe aktarma.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, [MATCH_REFUSED]);
    const query = matchQuery(status === MATCH_REFUSED);
    const locale = (await getLocale()) as Locale;
    const [t, first, summary, universities] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListIngestSourcesResponse>(
        getAdminListIngestSourcesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      readStripSummary(),
      loadUniversityCatalog(locale),
    ]);
    return (
      <AdminPage
        wide
        title={t('sources.title')}
        actions={
          <SocialImportAction
            universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
          />
        }
      >
        {summary ? <IngestStrip summary={summary} /> : null}
        <SourceTabs value="matches" counts={summary?.sources} />
        <p className="text-sm text-muted-foreground">{t('matches.intro')}</p>
        <FilterNav
          label={t('matches.filter')}
          path={ADMIN_PATHS.ingestMatches}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('matches.pending') },
            { value: MATCH_REFUSED, label: t('matches.refused') },
          ]}
        />
        <MatchList
          key={status ?? ''}
          params={query}
          first={first}
          universities={Object.fromEntries(universities.map((u) => [u.universityId, u.name]))}
          empty={t(status ? 'matches.emptyRefused' : 'matches.empty')}
        />
      </AdminPage>
    );
  });
}
