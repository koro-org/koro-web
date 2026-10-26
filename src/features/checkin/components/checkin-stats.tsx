import { getFormatter, getTranslations } from 'next-intl/server';

import { RefreshButton } from '@/components/actions/refresh-button';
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
    <section aria-labelledby="checkin-stats-title">
      <h2 id="checkin-stats-title">{t('title')}</h2>
      <dl>
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{t(key)}</dt>
            <dd>{format.number(value)}</dd>
          </div>
        ))}
      </dl>
      <p>
        {t('updatedAt', {
          time: format.dateTime(new Date(stats.updated_at), { timeStyle: 'medium' }),
        })}{' '}
        <RefreshButton pendingLabel={t('refreshing')}>{t('refresh')}</RefreshButton>
      </p>
    </section>
  );
}
