import { getFormatter, getTranslations } from 'next-intl/server';

import { formatUsdMicros } from '@/lib/money';
import type { IngestSummaryDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { spendNearCap } from '../list';

/**
 * Maliyet ve tazelik şeridi (07 §8.1 WEB-101; BE-231 `adminGetIngestSummary`): üç toplama ekranının başlığının altında
 * tek satır, yalnız karar verdiren dört sayı: "Bu ay $12,40 / $50 · 1.240 çağrı · Son çekim 12 dk önce · Onay bekleyen
 * 9". Tutarlar Go'nun mikro dolarıdır, yalnız biçimlenir (`formatUsdMicros`); harcama tavanın %80'ini geçince şerit
 * uyarı rengine döner ve nedeni ekran okuyucuya söylenir (`spendNearCap`). Özet okunamadıysa şerit hiç çizilmez.
 */
export async function IngestStrip({
  summary,
  now = new Date(),
}: {
  summary: IngestSummaryDTO;
  /** Göreli zamanın tabanı (test sabitler). */
  now?: Date;
}) {
  const [t, format] = await Promise.all([getTranslations('admin.ingest.strip'), getFormatter()]);
  const { month } = summary;
  const alert = spendNearCap(month);
  const lastRun = summary.last_run_at ? new Date(summary.last_run_at) : null;
  return (
    <section
      aria-label={t('label')}
      data-slot="ingest-strip"
      data-alert={alert || undefined}
      className={cn(
        '-mt-3 mb-5 rounded-xl text-sm',
        alert ? 'bg-warning px-3 py-2 text-warning-foreground' : 'text-muted-foreground',
      )}
    >
      <ul className="m-0 flex list-none flex-wrap items-center gap-x-2 gap-y-1 p-0 tabular-nums [&>li+li]:before:me-2 [&>li+li]:before:content-['·']">
        <li className={cn(alert && 'font-semibold')}>
          {t('spend', {
            spend: formatUsdMicros(month.spend_usd_micros),
            cap: formatUsdMicros(month.cap_usd_micros),
          })}
          {alert ? <span className="sr-only"> ({t('nearCap')})</span> : null}
        </li>
        <li>{t('calls', { count: month.calls })}</li>
        <li>
          {lastRun ? (
            <time
              dateTime={summary.last_run_at}
              title={format.dateTime(lastRun, { dateStyle: 'medium', timeStyle: 'short' })}
            >
              {t('lastRun', { time: format.relativeTime(lastRun, now) })}
            </time>
          ) : (
            t('noRun')
          )}
        </li>
        <li>{t('pending', { count: summary.pending_review })}</li>
      </ul>
    </section>
  );
}
