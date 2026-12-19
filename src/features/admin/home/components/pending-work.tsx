'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { QUEUE_REFRESH_MS } from '@/features/stats/queues';
import { Link } from '@/i18n/navigation';
import { getAdminQueues } from '@/lib/api/generated/endpoints/stats/stats';
import type { QueueStats } from '@/lib/api/generated/model';
import { NO_STORE } from '@/lib/download';
import { usePageVisible } from '@/lib/use-page-visible';

import { pendingBoxes } from '../home';

/**
 * Bekleyen işler (WEB-102, 07 §4.7; BE-196 `getAdminQueues`): sıfır olmayan her kuyruk bir kutu, kutu filtrelenmiş
 * listeye gider; hepsi sıfırsa "Bekleyen iş yok." İlk değer sunucudan; sekme görünürken `QUEUE_REFRESH_MS`'de bir ve
 * sekmeye dönülünce ham istekle yenilenir (sayılar anlık, kişisel veri yok; TanStack önbelleği yok). Yenileme hatası
 * sessizdir: son bilinen sayılar kalır. Bölümü çağıran yalnız en az bir kuyruk sayılmışsa çizer.
 */
export function PendingWork({
  initial,
  kvkkSecondApprovalOnly,
  ingestPending = null,
}: {
  initial: QueueStats;
  kvkkSecondApprovalOnly: boolean;
  /** Toplanan etkinliklerin onay kuyruğu (BE-231 özeti, sunucudan; yenilenmez). `null`: kutu yok. */
  ingestPending?: number | null;
}) {
  const t = useTranslations('admin.home.pending');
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

  const boxes = pendingBoxes(queues, kvkkSecondApprovalOnly, ingestPending) ?? [];
  if (boxes.length === 0) return <Ikincil>{t('none')}</Ikincil>;
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3 p-0">
      {boxes.map((box) => (
        <li key={box.key} className="min-w-0">
          <Link
            href={box.href}
            className="flex h-full flex-col gap-0.5 rounded-2xl bg-muted px-4 py-3 text-foreground no-underline hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="panel-govde-kucuk font-semibold text-muted-foreground">
              {t(box.key)}
            </span>
            <span className="text-[22px] leading-7 font-bold text-primary tabular-nums">
              {format.number(box.value)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
