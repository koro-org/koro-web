import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import {
  RunSourceNow,
  SourceRuns,
  SourceSettings,
  SourceSummary,
} from '@/features/admin/ingest/components/source-detail';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  type adminGetIngestSourceResponse,
  getAdminGetIngestSourceUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ingestSource');

/**
 * Toplama kaynağı (WEB-092; `adminGetIngestSource`, pad): durum rozetleri, ayarlar (aç/kapa, aralık), şimdi çalıştır,
 * son 20 koşu. Kaynağın etkinlikleri toplanan etkinlikler listesinde kaynak süzgeciyle.
 */
export default async function Page({ params }: AdminRouteParams<{ kaynak: string }>) {
  await openAdminPage(params);
  const { kaynak } = await params;
  if (!isUuid(kaynak)) notFound();
  return guardAdminPage(async () => {
    const [t, source] = await Promise.all([
      getTranslations('admin.ingest'),
      fetchMine<adminGetIngestSourceResponse>(getAdminGetIngestSourceUrl(kaynak)),
    ]);
    // Settings formu güncel veriyle kurulsun: Go `updated_at`'i değişince yeniden.
    return (
      <main id="main">
        <p>
          <Link href={ADMIN_PATHS.ingestSources}>{t('detail.back')}</Link>
        </p>
        <h1 className="break-words">{source.label}</h1>
        <SourceSummary source={source} />
        <RunSourceNow source={source} />
        <SourceSettings key={source.updated_at} source={source} />
        <SourceRuns runs={source.runs} />
        <p>
          <Link href={{ pathname: ADMIN_PATHS.importedEvents, query: { kaynak: source.id } }}>
            {t('detail.events')}
          </Link>
        </p>
      </main>
    );
  });
}
