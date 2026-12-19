import { getTranslations } from 'next-intl/server';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { EmptyState } from '@/components/ui/empty-state';
import {
  FinanceWork,
  HomeAlerts,
  HomeKpis,
  HomeSection,
  HomeSectionError,
  RecentActivity,
} from '@/features/admin/home/components/home-sections';
import { PendingWork } from '@/features/admin/home/components/pending-work';
import { homeAlerts, pendingBoxes } from '@/features/admin/home/home';
import { readIngestSummary, readRecent, settle } from '@/features/admin/home/server/read';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { todayIn } from '@/features/audit/filters';
import type { SearchParams } from '@/features/org/list';
import { statsRange } from '@/features/stats/range';
import { readQueues, readStats } from '@/features/stats/server/read';
import {
  type adminGetProductMetricsResponse,
  getAdminGetProductMetricsUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';

export const generateMetadata = adminTitle('home');

/**
 * Yönetim genel bakışı (WEB-102, 07 §4.7 PA): "bugün ne yapmalıyım". Sırayla bekleyen işler (BE-196
 * `getAdminQueues`, her platform rolüne; sıfır kutu gizli; toplamanın onay kuyruğu BE-231 özetinden), uyarılar (BE-231
 * `adminGetIngestSummary`: hatalı ve sessiz kaynak sayısı),
 * dört ölçüm (BE-164 `adminGetProductMetrics`, yalnız platform yöneticisi; dönem seçici yalnız dönem ölçümlerinde, kuyrukları
 * etkilemez) ve denetim kaydından son 8 işlem (BE-128, `auditList` ipucu). Her okuma ikincildir: Go 403/404/429 →
 * bölüm yok; başka Go hatası → bölüm yerinde "Yüklenemedi." Menüyü tekrar eden bölüm kartları yok (07 §1 ilke 8).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  const today = todayIn(new Date());
  const range = statsRange(await searchParams, today);
  const showMetrics = canHint(ctx.roles, 'platformStats');
  const showRecent = canHint(ctx.roles, 'auditList');
  const showIngest = canHint(ctx.roles, 'ingest');
  const [t, queues, metrics, recent, ingest] = await Promise.all([
    getTranslations('admin.home'),
    ctx.roles.length > 0 ? settle(readQueues()) : null,
    showMetrics
      ? settle(
          readStats<adminGetProductMetricsResponse>(
            (query) => getAdminGetProductMetricsUrl(query),
            range,
          ),
        )
      : null,
    showRecent ? settle(readRecent(today)) : null,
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
      <h1 className="sr-only">{t('title')}</h1>
      <PanelSayfa genis className="mx-auto max-w-[1260px] gap-8 *:min-w-0 lg:gap-10">
        {ctx.roles.length === 0 ? <EmptyState title={t('noSections')} /> : null}
        {pendingBoxes(queueData, kvkkSecondApprovalOnly, ingestPending) !== null ? (
          <PendingWork
            initial={queueData}
            kvkkSecondApprovalOnly={kvkkSecondApprovalOnly}
            ingestPending={ingestPending}
            ingestUnavailable={showIngest && summary === null}
          />
        ) : null}
        {queues && !queues.ok ? (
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
        {recent && !recent.ok ? (
          <HomeSection id="admin-home-recent" title={t('recent.title')}>
            <HomeSectionError requestId={recent.requestId} />
          </HomeSection>
        ) : null}
        {recent?.ok && recent.value ? <RecentActivity rows={recent.value} /> : null}
      </PanelSayfa>
    </main>
  );
}
