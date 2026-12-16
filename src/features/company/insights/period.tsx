import { useFormatter, useTranslations } from 'next-intl';

import { DonemCipi } from '@/components/koro/panel/panel-p2';
import type { StatsPeriod } from '@/features/stats/range';
import type { RangeDTO } from '@/lib/api/generated/model';

/** Dönem çipi (prototip `p1-donem`): "Son 30 gün · 3 Kas – 2 Ara"; gün aralığı yanıtın `range`'i (Europe/Istanbul). */
export function DonemCipiMetni({
  period,
  range,
}: {
  period: StatsPeriod | 'ozel';
  range: RangeDTO;
}) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  const gun = (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00Z`), {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Istanbul',
    });
  return (
    <DonemCipi>
      {t('donem', { label: t(`donemAdi.${period}`), from: gun(range.from), to: gun(range.to) })}
    </DonemCipi>
  );
}
