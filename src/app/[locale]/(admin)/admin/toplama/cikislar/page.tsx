import { getTranslations } from 'next-intl/server';

import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { AdminPage } from '@/features/admin/components/admin-page';
import { IngestStrip } from '@/features/admin/ingest/components/ingest-strip';
import { OptOutAction } from '@/features/admin/ingest/components/opt-out-action';
import { OptOutList } from '@/features/admin/ingest/components/opt-out-list';
import { SourceTabs } from '@/features/admin/ingest/components/source-tabs';
import { OPT_OUT_PLATFORMS, PLATFORM_PARAM } from '@/features/admin/ingest/list';
import { readStripSummary } from '@/features/admin/ingest/server/summary';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListSocialOptOutsResponse,
  getAdminListSocialOptOutsUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { AdminListSocialOptOutsParams } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestOptOuts');

/**
 * Kaynaklar'ın "Çıkışlar" sekmesi (WEB-135; BE-253 `adminListSocialOptOuts`, pad): okunmamasını isteyen hesaplar, en
 * yeni önce. Adreste yalnız platform (`?platform=`, sözleşmenin değerleri); hesap adı adrese yazılmaz.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const platform = enumParam(await searchParams, PLATFORM_PARAM, OPT_OUT_PLATFORMS);
    const query: AdminListSocialOptOutsParams = platform ? { platform } : {};
    const [t, first, summary] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminListSocialOptOutsResponse>(
        getAdminListSocialOptOutsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      readStripSummary(),
    ]);
    return (
      <AdminPage wide title={t('sources.title')} actions={<OptOutAction />}>
        {summary ? <IngestStrip summary={summary} /> : null}
        <SourceTabs value="optOuts" counts={summary?.sources} />
        <FilterNav
          chips
          label={t('optOuts.platformFilter')}
          path={ADMIN_PATHS.ingestOptOuts}
          name={PLATFORM_PARAM}
          current={platform}
          options={[
            { label: t('all') },
            ...OPT_OUT_PLATFORMS.map((value) => ({
              value,
              label: t(`optOut.platforms.${value}`),
            })),
          ]}
        />
        <OptOutList
          key={platform ?? ''}
          params={query}
          first={first}
          empty={
            platform ? (
              <>
                <span className="block">{t('optOuts.emptyFilter')}</span>
                <Link className={baglantiClassName} href={ADMIN_PATHS.ingestOptOuts}>
                  {t('optOuts.clearFilter')}
                </Link>
              </>
            ) : (
              t('optOuts.empty')
            )
          }
        />
      </AdminPage>
    );
  });
}
