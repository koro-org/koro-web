import { getTranslations } from 'next-intl/server';

import { ImportedClubList } from '@/features/admin/ingest/components/imported-club-list';
import { REVIEW_PARAM } from '@/features/admin/ingest/list';
import { ADMIN_PAGE_SIZE, flagParam } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import type { SearchParams } from '@/features/org/list';
import {
  type adminListImportedClubsResponse,
  getAdminListImportedClubsUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListImportedClubsParams } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('importedClubs');

/**
 * Resmî listelerden gelen kulüpler (WEB-092; `adminListImportedClubs`, pad). "Kategori incelemesi bekleyenler"
 * (`?inceleme=1` → `needs_review=true`) düzeltme kuyruğudur.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const review = flagParam(search, REVIEW_PARAM);
    const query: AdminListImportedClubsParams = review ? { needs_review: 'true' } : {};
    const [t, first] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListImportedClubsResponse>(
        getAdminListImportedClubsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('clubs.title')}</h1>
        <p>{t('clubs.intro')}</p>
        <FilterNav
          label={t('clubs.reviewFilter')}
          path={ADMIN_PATHS.importedClubs}
          name={REVIEW_PARAM}
          current={review ? '1' : undefined}
          options={[{ label: t('all') }, { value: '1', label: t('clubs.needsReviewFilter') }]}
        />
        <ImportedClubList key={JSON.stringify(query)} params={query} first={first} />
      </main>
    );
  });
}
