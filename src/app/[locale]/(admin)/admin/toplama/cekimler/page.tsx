import { getLocale, getTranslations } from 'next-intl/server';

import { FilterBar } from '@/components/koro/filter-bar';
import { PageHeader } from '@/components/ui/page-header';
import { IngestStrip } from '@/features/admin/ingest/components/ingest-strip';
import { RunLog } from '@/features/admin/ingest/components/run-log';
import {
  FAILED_OUTCOMES_VALUE,
  isRunDatePreset,
  OUTCOME_PARAM,
  outcomeQuery,
  RUN_DATE_PARAM,
  RUN_DATE_PRESETS,
  runsFrom,
  SOURCE_PARAM,
  UNIVERSITY_PARAM,
} from '@/features/admin/ingest/list';
import { readStripSummary } from '@/features/admin/ingest/server/summary';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { idParam, type SearchParams } from '@/features/org/list';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import {
  type adminListIngestRunsResponse,
  type adminListIngestSourcesResponse,
  getAdminListIngestRunsUrl,
  getAdminListIngestSourcesUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import {
  AdminIngestRunDTOOutcome,
  type AdminListIngestRunsParams,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestRuns');

const OUTCOMES = Object.values(AdminIngestRunDTOOutcome);
const first = (search: SearchParams, name: string) => {
  const raw = search[name];
  return Array.isArray(raw) ? raw[0] : raw;
};

/**
 * Çekimler (07 §4.9 KL, §8.1 WEB-101; BE-231 `adminListIngestRuns`): bütün kaynakların çekimleri, en yeni önce, gün
 * başlıklarıyla. Filtre (bilinçli GET, `FilterBar`): sonuç (`?sonuc=` Go enum'u ya da `basarisiz` = başarısızların
 * hepsi), kaynak (`?kaynak=` UUID; seçenekler ilk 100 kaynak), üniversite (`?universite=` UUID, public dizin), tarih
 * (`?tarih=bugun|7-gun|30-gun`; yoksa Go'nun tuttuğu 90 gün). Üstte maliyet ve tazelik şeridi.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const outcomeValue = first(search, OUTCOME_PARAM);
    const outcome = outcomeQuery(outcomeValue, OUTCOMES);
    const sourceId = idParam(search, SOURCE_PARAM);
    const universityId = idParam(search, UNIVERSITY_PARAM);
    const dateValue = first(search, RUN_DATE_PARAM);
    const preset = isRunDatePreset(dateValue) ? dateValue : undefined;
    const query: AdminListIngestRunsParams = {
      ...(outcome ? { outcome } : {}),
      ...(sourceId ? { source_id: sourceId } : {}),
      ...(universityId ? { university_id: universityId } : {}),
      ...(preset ? { from: runsFrom(preset, new Date()) } : {}),
    };
    const locale = (await getLocale()) as Locale;
    const [t, firstPage, summary, sources, universities] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListIngestRunsResponse>(
        getAdminListIngestRunsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      readStripSummary(),
      fetchMine<adminListIngestSourcesResponse>(getAdminListIngestSourcesUrl({ limit: 100 }), {
        missing: [403, 404, 429],
      }),
      loadUniversityCatalog(locale),
    ]);
    const filtered = Object.keys(query).length > 0;
    return (
      <main id="main">
        <PageHeader title={t('runs.title')} />
        {summary ? <IngestStrip summary={summary} /> : null}
        <FilterBar
          path={ADMIN_PATHS.ingestRuns}
          label={t('runs.filters.label')}
          fields={[
            {
              kind: 'select',
              name: OUTCOME_PARAM,
              label: t('runs.filters.outcome'),
              value: outcome ? outcomeValue : undefined,
              options: [
                { value: FAILED_OUTCOMES_VALUE, label: t('runs.filters.failed') },
                ...OUTCOMES.map((value) => ({ value, label: t(`outcomes.${value}`) })),
              ],
            },
            {
              kind: 'select',
              name: RUN_DATE_PARAM,
              label: t('runs.filters.date'),
              value: preset,
              options: (Object.keys(RUN_DATE_PRESETS) as (keyof typeof RUN_DATE_PRESETS)[]).map(
                (value) => ({ value, label: t(`runs.filters.dates.${value}`) }),
              ),
            },
            {
              kind: 'select',
              name: SOURCE_PARAM,
              label: t('runs.filters.source'),
              value: sourceId,
              options: (sources?.items ?? []).map((s) => ({ value: s.id, label: s.label })),
            },
            {
              kind: 'select',
              name: UNIVERSITY_PARAM,
              label: t('runs.filters.university'),
              value: universityId,
              options: universities.map((u) => ({ value: u.universityId, label: u.name })),
            },
          ]}
        />
        <RunLog
          key={JSON.stringify(query)}
          params={query}
          first={firstPage}
          empty={
            filtered ? (
              <>
                {t('runs.emptyFiltered')}{' '}
                <Link href={ADMIN_PATHS.ingestRuns}>{t('sources.clearFilter')}</Link>
              </>
            ) : (
              t('runs.empty')
            )
          }
        />
      </main>
    );
  });
}
