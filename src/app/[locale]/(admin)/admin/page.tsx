import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import {
  HomeAlerts,
  HomeKpis,
  HomeSection,
  HomeSectionError,
  RangeMenu,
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
 * dört ölçüm (BE-164 `adminGetProductMetrics`, yalnız platform yöneticisi; dönem seçici başlıkta, kuyrukları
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
  // Toplama özeti ikincildir: okunamazsa uyarılar ve onay kuyruğu kutusu yalnız görünmez (bölüm hatası yok).
  const summary = ingest?.ok ? ingest.value : null;
  const alerts = summary ? homeAlerts(summary) : [];
  const ingestPending = summary ? summary.pending_review : null;
  const metricsData = metrics?.ok ? metrics.value?.data : undefined;
  const kvkkSecondApprovalOnly = !canHint(ctx.roles, 'dsrManage');
  const queueData = queues?.ok ? queues.value : null;
  return (
    <main id="main">
      <PageHeader
        title={t('title')}
        actions={
          metricsData ? (
            <RangeMenu range={{ from: metricsData.from, to: metricsData.to }} today={today} />
          ) : undefined
        }
      />
      {ctx.roles.length === 0 ? <EmptyState title={t('noSections')} /> : null}
      {queues &&
      (!queues.ok || (queueData && pendingBoxes(queueData, false, ingestPending) !== null)) ? (
        <HomeSection id="admin-home-pending" title={t('pending.title')}>
          {queues.ok && queueData ? (
            <PendingWork
              initial={queueData}
              kvkkSecondApprovalOnly={kvkkSecondApprovalOnly}
              ingestPending={ingestPending}
            />
          ) : (
            <HomeSectionError requestId={queues.ok ? undefined : queues.requestId} />
          )}
        </HomeSection>
      ) : null}
      <HomeAlerts alerts={alerts} />
      {metrics && !metrics.ok ? (
        <HomeSection id="admin-home-kpis" title={t('kpis.title')}>
          <HomeSectionError requestId={metrics.requestId} />
        </HomeSection>
      ) : null}
      {metricsData ? <HomeKpis metrics={metricsData} /> : null}
      {recent && !recent.ok ? (
        <HomeSection id="admin-home-recent" title={t('recent.title')}>
          <HomeSectionError requestId={recent.requestId} />
        </HomeSection>
      ) : null}
      {recent?.ok && recent.value ? <RecentActivity rows={recent.value} /> : null}
    </main>
  );
}
