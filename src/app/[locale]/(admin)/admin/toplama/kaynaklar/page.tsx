import { getLocale, getTranslations } from 'next-intl/server';

import {
  CreateSourceForm,
  PilotSourcesForm,
} from '@/features/admin/ingest/components/source-forms';
import { SourceList } from '@/features/admin/ingest/components/source-list';
import { ENABLED_PARAM, SOURCE_ENABLED, SOURCE_KINDS } from '@/features/admin/ingest/list';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';
import {
  type adminListIngestSourcesResponse,
  getAdminListIngestSourcesUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListIngestSourcesParams } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestSources');

/**
 * Toplama kaynakları (WEB-092; `adminListIngestSources`, pad). Süzgeçler (tür, açık/kapalı) Go'nun enum'ları, adreste.
 * Kaynak ekleme ve pilot üniversitenin yerleşik kaynakları aynı sayfada; üniversite seçenekleri public dizinden.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const kind = enumParam(search, KIND_PARAM, SOURCE_KINDS);
    const enabled = enumParam(search, ENABLED_PARAM, SOURCE_ENABLED);
    const query: AdminListIngestSourcesParams = {
      ...(kind ? { kind } : {}),
      ...(enabled ? { enabled } : {}),
    };
    const locale = (await getLocale()) as Locale;
    const [t, first, universities] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListIngestSourcesResponse>(
        getAdminListIngestSourcesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      loadUniversityCatalog(locale),
    ]);
    const options = universities.map((u) => ({ value: u.universityId, label: u.name }));
    const current = { [KIND_PARAM]: kind, [ENABLED_PARAM]: enabled };
    return (
      <main id="main">
        <h1>{t('sources.title')}</h1>
        <p>{t('sources.intro')}</p>
        <FilterNav
          label={t('sources.kindFilter')}
          path={ADMIN_PATHS.ingestSources}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('all') },
            ...SOURCE_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) })),
          ]}
        />
        <FilterNav
          label={t('sources.enabledFilter')}
          path={ADMIN_PATHS.ingestSources}
          name={ENABLED_PARAM}
          current={enabled}
          query={current}
          options={[
            { label: t('all') },
            ...SOURCE_ENABLED.map((value) => ({ value, label: t(`enabledValues.${value}`) })),
          ]}
        />
        <SourceList key={JSON.stringify(query)} params={query} first={first} />
        <CreateSourceForm universities={options} />
        <PilotSourcesForm universities={options} />
      </main>
    );
  });
}
