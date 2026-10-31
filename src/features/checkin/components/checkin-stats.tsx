import { getFormatter, getTranslations } from 'next-intl/server';

import { RefreshButton } from '@/components/actions/refresh-button';
import { SectionCard } from '@/components/ui/card';
import { Stat, StatGrid } from '@/components/ui/stat';
import type { CheckinStatsDTO } from '@/lib/api/generated/model';

/**
 * Kapı sayacı (`getCheckinStats`; WEB-010): koltuk sahipleri, girenler, geçersiz kılınanlar, bekleme listesi,
 * yoklama kapanınca gelmeyenler. Canlı pano (WebSocket `…/check-ins/live`) bu sürümde yok: "Yenile" sunucudan okur;
 * her okutmadan sonra da yenilenir.
 */
export async function CheckinStats({ stats }: { stats: CheckinStatsDTO }) {
  const t = await getTranslations('checkin.stats');
  const format = await getFormatter();
  const rows = [
    ['confirmed', stats.confirmed],
    ['checkedIn', stats.checked_in],
    ['voided', stats.voided],
    ['waitlisted', stats.waitlisted],
    ['noShow', stats.no_show],
  ] as const;
  return (
    <SectionCard aria-labelledby="checkin-stats-title">
      <h2 id="checkin-stats-title">{t('title')}</h2>
      <StatGrid className="lg:grid-cols-5">
        {rows.map(([key, value]) => (
          <Stat key={key} label={t(key)} value={format.number(value)} />
        ))}
      </StatGrid>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {t('updatedAt', {
          time: format.dateTime(new Date(stats.updated_at), { timeStyle: 'medium' }),
        })}{' '}
        <RefreshButton pendingLabel={t('refreshing')}>{t('refresh')}</RefreshButton>
      </p>
    </SectionCard>
  );
}
