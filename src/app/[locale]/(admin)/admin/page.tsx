import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { EmptyState } from '@/components/ui/empty-state';
import { HomeCharts } from '@/features/admin/home/components/home-charts';
import {
  AuditLink,
  FinanceWork,
  HomeAlerts,
  HomeKpis,
  HomeSection,
  HomeSectionError,
} from '@/features/admin/home/components/home-sections';
import { PendingWork } from '@/features/admin/home/components/pending-work';
import { homeAlerts, isDefaultPeriod, pendingBoxes } from '@/features/admin/home/home';
import { readIngestSummary, settle } from '@/features/admin/home/server/read';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { todayIn } from '@/features/audit/filters';
import { MfaRequiredCard } from '@/features/org/components/org-forbidden';
import type { SearchParams } from '@/features/org/list';
import { type StatsRange, statsRange } from '@/features/stats/range';
import { readQueues, readStats } from '@/features/stats/server/read';
import {
  type adminGetProductMetricsResponse,
  getAdminGetProductMetricsUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import {
  type getAdminStatsResponse,
  getGetAdminStatsUrl,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = adminTitle('home');

/** Go'nun varsayılanı: bugün dahil son 30 gün. */
const LAST_30_DAYS: StatsRange = { query: {}, invalid: false };

const readMetrics = (range: StatsRange) =>
  settle(
    readStats<adminGetProductMetricsResponse>(
      (query) => getAdminGetProductMetricsUrl(query),
      range,
    ),
  );

/**
 * Yönetim genel bakışı (WEB-102, 07 §4.7 PA): "bugün ne yapmalıyım". Sırayla bekleyen işler (BE-196
 * `getAdminQueues`, her platform rolüne; sıfır kutu gizli; toplamanın onay kuyruğu BE-231 özetinden), uyarılar (BE-231
 * `adminGetIngestSummary`: hatalı ve sessiz kaynak sayısı),
 * dört ölçüm (BE-164 `adminGetProductMetrics`, yalnız platform yöneticisi; dönem seçici yalnız dönem ölçümlerinde, kuyrukları
 * etkilemez) ve dönem seçiciden bağımsız grafikler (WEB-198: Öğrenciler, Kulüpler; BE-163 `getAdminStats` + aynı ölçümler,
 * her zaman son 30 gün; WEB-202: aktif öğrencinin 12 haftası). KVKK sorumlusunda denetim kaydına bağlantı. Denetim kaydı burada okunmaz. Her okuma ikincildir: Go 403/404/429 →
 * bölüm yok; oturumda ikinci adım eksikse sayıların yerinde tek doğrulama uyarısı (`MfaRequiredCard`, WEB-209); başka Go hatası → bölüm yerinde "Yüklenemedi." Menüyü tekrar eden bölüm kartları yok (07 §1 ilke 8).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  const today = todayIn(new Date());
  const range = statsRange(await searchParams, today);
  const showMetrics = canHint(ctx.roles, 'platformStats');
  // Platform yöneticisi denetim kaydına menüden gider; kısa sayfalı KVKK sorumlusunda bağlantı sayfada da var.
  const showAudit = canHint(ctx.roles, 'auditList') && !showMetrics;
  const showIngest = canHint(ctx.roles, 'ingest');
  const [t, queues, metrics, last30, stats, ingest] = await Promise.all([
    getTranslations('admin.home'),
    ctx.roles.length > 0 ? settle(readQueues()) : null,
    showMetrics ? readMetrics(range) : null,
    showMetrics && !isDefaultPeriod(range.query, today) ? readMetrics(LAST_30_DAYS) : null,
    showMetrics
      ? settle(
          readStats<getAdminStatsResponse>((query) => getGetAdminStatsUrl(query), LAST_30_DAYS),
        )
      : null,
    showIngest ? settle(readIngestSummary()) : null,
  ]);
  // Kuyruklar ve toplama özeti bağımsızdır. Birinin hatası diğerinin saydığı işleri gizlemez.
  const summary = ingest?.ok ? ingest.value : null;
  const alerts = summary ? homeAlerts(summary) : [];
  const ingestPending = summary ? summary.pending_review : null;
  const metricsData = metrics?.ok ? metrics.value?.data : undefined;
  const kvkkSecondApprovalOnly = !canHint(ctx.roles, 'dsrManage');
  const queueData = queues?.ok ? queues.value : null;
  return (
    <main id="main">
      <PanelBaslik boy="gizli">{t('title')}</PanelBaslik>
      <PanelSayfa genis className="mx-auto max-w-[1260px] gap-8 *:min-w-0 lg:gap-10">
        {ctx.roles.length === 0 ? <EmptyState title={t('noSections')} /> : null}
        {pendingBoxes(queueData, kvkkSecondApprovalOnly, ingestPending) !== null ? (
          <PendingWork
            initial={queueData}
            today={today}
            kvkkSecondApprovalOnly={kvkkSecondApprovalOnly}
            ingestPending={ingestPending}
            ingestUnavailable={showIngest && summary === null}
          />
        ) : null}
        {queues && !queues.ok && queues.mfaRequired ? <MfaRequiredCard /> : null}
        {queues && !queues.ok && !queues.mfaRequired ? (
          <HomeSection
            id="admin-home-queues-error"
            title={ingestPending ? t('pending.others') : t('pending.title')}
          >
            <HomeSectionError requestId={queues.requestId} />
          </HomeSection>
        ) : null}
        {ingest && !ingest.ok ? (
          <HomeSection id="admin-home-ingest-error" title={t('pending.ingestQueue')}>
            <HomeSectionError requestId={ingest.requestId} />
          </HomeSection>
        ) : null}
        <FinanceWork roles={ctx.roles} />
        <HomeAlerts alerts={alerts} />
        {metrics && !metrics.ok ? (
          <HomeSection id="admin-home-kpis" title={t('kpis.title')}>
            <HomeSectionError requestId={metrics.requestId} />
          </HomeSection>
        ) : null}
        {metricsData ? <HomeKpis metrics={metricsData} today={today} /> : null}
        {metricsData && stats ? (
          <HomeCharts
            current={metricsData.current}
            period30={
              last30 === null
                ? { ok: true, value: metricsData.period }
                : last30.ok
                  ? { ok: true, value: last30.value?.data.period ?? null }
                  : last30
            }
            stats={stats.ok ? { ok: true, value: stats.value?.data ?? null } : stats}
            weekly={metricsData.active_students_weekly}
            today={today}
          />
        ) : null}
        {showAudit ? <AuditLink /> : null}
      </PanelSayfa>
    </main>
  );
}
