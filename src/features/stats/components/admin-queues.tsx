'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Stat, StatGrid } from '@/components/ui/stat';
import { Link } from '@/i18n/navigation';
import { getAdminQueues } from '@/lib/api/generated/endpoints/stats/stats';
import type { QueueStats } from '@/lib/api/generated/model';
import { NO_STORE } from '@/lib/download';
import { usePageVisible } from '@/lib/use-page-visible';

import { queueRows, QUEUE_REFRESH_MS } from '../queues';

/**
 * Kuyruk kartının satırları (BE-196, WEB-086). İlk değer sunucudan (`getAdminQueues`); sekme görünürken
 * `QUEUE_REFRESH_MS`'de bir ve sekmeye dönülünce ham istekle yenilenir (sayılar anlık, kişisel veri yok; TanStack
 * önbelleği yok). Yenileme hatası sessizdir: son bilinen sayılar kalır.
 */
export function AdminQueueGrid({
  initial,
  kvkkSecondApprovalOnly,
}: {
  initial: QueueStats;
  kvkkSecondApprovalOnly: boolean;
}) {
  const t = useTranslations('stats.admin.queues');
  const format = useFormatter();
  const [queues, setQueues] = useState(initial);
  const visible = usePageVisible();

  const refresh = useCallback(async () => {
    try {
      const response = await getAdminQueues(NO_STORE);
      if (response.status === 200) setQueues(response.data);
    } catch {
      // Ağ hatası: son bilinen sayılar kalır.
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => void refresh(), QUEUE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [visible, refresh]);

  // Sekmeye dönülünce beklemeden yenile (ilk çizimde değil: veri sunucudan taze geldi).
  const wasVisible = useRef(true);
  useEffect(() => {
    if (visible && !wasVisible.current) void refresh();
    wasVisible.current = visible;
  }, [visible, refresh]);

  return (
    <StatGrid className="lg:grid-cols-3">
      {queueRows(queues, kvkkSecondApprovalOnly).map((row) => (
        <Stat
          key={row.key}
          label={t(row.key)}
          value={format.number(row.value)}
          hint={<Link href={row.href}>{t('open')}</Link>}
        />
      ))}
    </StatGrid>
  );
}
