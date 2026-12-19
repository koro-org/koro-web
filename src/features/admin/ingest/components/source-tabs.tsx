import { getTranslations } from 'next-intl/server';

import { LinkTabs } from '@/components/ui/link-tabs';
import { STATUS_PARAM } from '@/features/org/list';
import type { IngestSummaryDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { HEALTH_TABS, type HealthTab } from '../list';

/**
 * Kaynakların sekmeleri (07 §4.3): Tümü · Hata · Sessiz · Duraklatıldı (`?durum=`, sayaçlar özetten) ve ayrı rotalar
 * Eşleme (`toplama/eslemeler`, WEB-147) ile Çıkışlar (`toplama/cikislar`, WEB-135; onay kuyruğunun Kulüpler sekmesi
 * gibi).
 */
export async function SourceTabs({
  value,
  counts,
}: {
  value: HealthTab | 'all' | 'matches' | 'optOuts';
  counts?: IngestSummaryDTO['sources'];
}) {
  const t = await getTranslations('admin.ingest');
  return (
    <LinkTabs
      className="mb-0 max-sm:[&>ul]:flex-wrap"
      label={t('sources.tabs')}
      value={value}
      items={[
        { value: 'all', href: ADMIN_PATHS.ingestSources, label: t('all'), count: counts?.total },
        ...HEALTH_TABS.map((health) => ({
          value: health,
          href: `${ADMIN_PATHS.ingestSources}?${STATUS_PARAM}=${health}`,
          label: t(`health.${health}`),
          count: counts?.[health],
        })),
        { value: 'matches', href: ADMIN_PATHS.ingestMatches, label: t('sources.matchesTab') },
        { value: 'optOuts', href: ADMIN_PATHS.ingestOptOuts, label: t('sources.optOutsTab') },
      ]}
    />
  );
}
