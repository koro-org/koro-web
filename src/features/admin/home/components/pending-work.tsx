'use client';

import { ArrowRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { todayIn } from '@/features/audit/filters';
import { QUEUE_REFRESH_MS } from '@/features/stats/queues';
import { Link } from '@/i18n/navigation';
import { getAdminQueues } from '@/lib/api/generated/endpoints/stats/stats';
import type { QueueStats } from '@/lib/api/generated/model';
import { NO_STORE } from '@/lib/download';
import { usePageVisible } from '@/lib/use-page-visible';
import { cn } from '@/lib/utils';

import { pendingBoxes, waitingDays } from '../home';

/**
 * Bekleyen işler (BE-196 `getAdminQueues`): dolu kuyrukların ilki öne çıkar, her satır filtreli listeye gider.
 * İlk değer sunucudan; sekme görünürken `QUEUE_REFRESH_MS`'de bir ve
 * sekmeye dönülünce ham istekle yenilenir (sayılar anlık, kişisel veri yok; TanStack önbelleği yok). Yenileme hatası
 * sessizdir: son bilinen sayılar kalır. Her işin altında en eskisinin kaç gündür beklediği yazar (WEB-202). Bölümü çağıran yalnız en az bir kuyruk sayılmışsa çizer.
 */
export function PendingWork({
  initial,
  today: initialToday,
  kvkkSecondApprovalOnly,
  ingestPending = null,
  ingestUnavailable = false,
}: {
  initial: QueueStats | null;
  /** Sunucunun günü (`YYYY-MM-DD`, Istanbul): bekleme süresi iki tarafta aynı çizilir. */
  today: string;
  kvkkSecondApprovalOnly: boolean;
  /** Toplanan etkinliklerin onay kuyruğu (BE-231 özeti, sunucudan; yenilenmez). */
  ingestPending?: number | null;
  /** Bu rol için istenen toplama özeti okunamadıysa eksik sayımda boş liste ilan edilmez. */
  ingestUnavailable?: boolean;
}) {
  const t = useTranslations('admin.home.pending');
  const [queues, setQueues] = useState(initial);
  const [today, setToday] = useState(initialToday);
  const visible = usePageVisible();

  const refresh = useCallback(async () => {
    try {
      const response = await getAdminQueues(NO_STORE);
      if (response.status === 200) {
        setQueues(response.data);
        setToday(todayIn(new Date()));
      }
    } catch {
      // Ağ hatası: son bilinen sayılar kalır.
    }
  }, []);

  useEffect(() => {
    if (!visible || !initial) return;
    const timer = window.setInterval(() => void refresh(), QUEUE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [visible, refresh, initial]);

  // Sekmeye dönülünce beklemeden yenile (ilk çizimde değil: veri sunucudan taze geldi).
  const wasVisible = useRef(true);
  useEffect(() => {
    if (initial && visible && !wasVisible.current) void refresh();
    wasVisible.current = visible;
  }, [visible, refresh, initial]);

  const boxes = pendingBoxes(queues, kvkkSecondApprovalOnly, ingestPending);
  if (!boxes) return null;
  if (boxes.length === 0) {
    if (!queues || ingestUnavailable) return null;
    return (
      <section aria-labelledby="admin-home-pending" className="flex flex-col gap-2">
        <h2 id="admin-home-pending" className="m-0 panel-baslik-2">
          {t('title')}
        </h2>
        <p className="m-0 text-muted-foreground">{t('none')}</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="admin-home-pending">
      <ul className="m-0 list-none p-0">
        {boxes.map(({ key, href, value, oldest }, index) => {
          const first = index === 0;
          const days = waitingDays(oldest, today);
          return (
            <li key={key} className="min-w-0 [&:nth-child(n+3)]:border-t">
              <Link
                href={href}
                className={cn(
                  'group flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-foreground no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  first
                    ? 'gap-y-5 rounded-[20px] bg-secondary p-5 text-secondary-foreground lg:p-8'
                    : 'min-h-14 flex-nowrap py-3 font-medium',
                )}
              >
                <div className="min-w-0 flex-[1_1_18rem]">
                  {first ? (
                    <h2
                      id="admin-home-pending"
                      className="m-0 mb-2 panel-baslik-3 text-muted-foreground"
                    >
                      {t('title')}
                    </h2>
                  ) : null}
                  <span
                    className={
                      first ? 'block text-2xl font-bold tracking-tight xl:text-3xl' : undefined
                    }
                  >
                    {t(`summary.${key}`, { count: value })}
                  </span>
                  {days === null ? null : (
                    <span
                      className={cn(
                        'block text-muted-foreground tabular-nums',
                        first ? 'mt-1 text-base' : 'text-[13px] leading-[18px] font-normal',
                      )}
                    >
                      {t('oldest', { count: value, days })}
                    </span>
                  )}
                </div>
                <span
                  className={
                    first
                      ? cn(
                          buttonVariants(),
                          'group-hover:bg-primary/90 lg:panel:min-h-12 lg:panel:px-6',
                        )
                      : 'inline-flex items-center gap-2 font-semibold text-primary group-hover:underline'
                  }
                >
                  <span className={first ? undefined : 'max-sm:sr-only'}>{t(`open.${key}`)}</span>
                  <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
