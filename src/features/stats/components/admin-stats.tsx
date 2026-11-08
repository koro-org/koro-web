import { getTranslations } from 'next-intl/server';

import { Stat, StatGrid } from '@/components/ui/stat';
import type {
  KeyCount,
  MetricDTO,
  PlatformStats,
  ProductMetricsDTO,
  QueueStats,
} from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';

import { labelOr, metricFraction, metricView, splitNorthStar } from '../format';
import { AdminQueueGrid } from './admin-queues';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Yönetim ana sayfasının istatistikleri (WEB-049): ürün ölçümleri (BE-164 `adminGetProductMetrics`; kuzey yıldızı
 * başta, dönem ve anlık ölçümler ayrı) ve operasyon sayıları (BE-163 `getAdminStats`: kullanıcılar, kurumlar, içerik,
 * etkinlikler). İkisi de yalnız platform yöneticisine açık; okunamayan bölüm (`null`) çizilmez. Kuyruk kartı her
 * platform rolüne (BE-196 `getAdminQueues`, `AdminQueues`).
 */
type Text = Awaited<ReturnType<typeof statsText>>;

export async function ProductMetrics({ metrics }: { metrics: ProductMetricsDTO }) {
  const text = await statsText();
  const { t, format } = text;
  const { northStar, rest } = splitNorthStar(metrics.period);
  return (
    <StatsSection id="stats-metrics" title={t('metrics.title')}>
      <p className="text-sm text-muted-foreground">{t('metrics.intro')}</p>
      {northStar ? (
        <StatGrid className="sm:grid-cols-1 lg:grid-cols-1">
          <MetricStat metric={northStar} text={text} />
        </StatGrid>
      ) : null}
      <h3>{t('metrics.period')}</h3>
      <StatGrid>
        {rest.map((m) => (
          <MetricStat key={m.metric} metric={m} text={text} />
        ))}
      </StatGrid>
      <h3>{t('metrics.current')}</h3>
      <p className="text-sm text-muted-foreground">
        {t('metrics.asOf', {
          time: format.dateTime(new Date(metrics.as_of), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        })}
      </p>
      <StatGrid>
        {metrics.current.map((m) => (
          <MetricStat key={m.metric} metric={m} text={text} />
        ))}
      </StatGrid>
      <p className="text-sm text-muted-foreground">{t('metrics.note')}</p>
    </StatsSection>
  );
}

function MetricStat({ metric, text }: { metric: MetricDTO; text: Text }) {
  const { t, format, num, rate } = text;
  const view = metricView(metric);
  const value =
    view.kind === 'suppressed'
      ? t('metrics.suppressed')
      : view.kind === 'none'
        ? t('metrics.noData')
        : view.kind === 'money'
          ? formatMoney(view.kurus)
          : view.kind === 'ratio'
            ? rate(view.value)
            : view.kind === 'average'
              ? format.number(view.value, { maximumFractionDigits: 1 })
              : num(view.value);
  const fraction = metricFraction(metric);
  return (
    <Stat
      label={labelOr(t, 'metrics.names', metric.metric)}
      value={value}
      hint={
        fraction
          ? t('metrics.fraction', {
              numerator: fraction.numerator,
              denominator: fraction.denominator,
            })
          : undefined
      }
    />
  );
}

/**
 * Kuyruk kartı (BE-196 `getAdminQueues`, WEB-086): her platform rolüne, işleyebildiği kuyrukların anlık sayıları
 * (`null` satır gizli; hepsi `null` → çağıran kartı hiç çizmez, `hasQueues`). Satırlar istemcide yenilenir
 * (`AdminQueueGrid`). `kvkkSecondApprovalOnly`: ipucu (dpo olmayan platform yöneticisi), etiket "ikinci onay" der.
 */
export async function AdminQueues({
  queues,
  kvkkSecondApprovalOnly = false,
}: {
  queues: QueueStats;
  kvkkSecondApprovalOnly?: boolean;
}) {
  const { t } = await statsText();
  return (
    <StatsSection id="stats-queues" title={t('admin.queues.title')}>
      <AdminQueueGrid initial={queues} kvkkSecondApprovalOnly={kvkkSecondApprovalOnly} />
    </StatsSection>
  );
}

/**
 * Operasyon sayıları (BE-163 `getAdminStats`; yalnız platform yöneticisi): kullanıcılar, kurumlar, içerik, etkinlikler.
 * Kuyruklar ayrı kartta (`AdminQueues`, BE-196: her platform rolü).
 */
export async function PlatformOverview({ stats }: { stats: PlatformStats }) {
  const text = await statsText();
  const { t, num, rate } = text;
  const [tUsers, tPersonas, tKinds, tOrgStatuses, tPosts, tReports] = await Promise.all([
    getTranslations('admin.users.statuses'),
    getTranslations('auth.personas'),
    getTranslations('admin.orgKinds'),
    getTranslations('admin.orgStatuses'),
    getTranslations('postsManage.statuses'),
    getTranslations('admin.moderation.reports.statuses'),
  ]);
  const rows = (items: readonly KeyCount[], tr: Parameters<typeof labelOr>[0]) =>
    items.map((i) => ({ key: i.key, label: labelOr(tr, '', i.key), value: num(i.count) }));
  const u = stats.users;
  const e = stats.events;
  const c = stats.content;
  return (
    <>
      <StatsSection id="stats-users" title={t('admin.users.title')}>
        <StatGrid>
          <Stat label={t('admin.users.total')} value={num(u.total)} />
          <Stat label={t('admin.users.newInRange')} value={num(u.new_in_range)} />
          <Stat label={t('admin.users.emailVerified')} value={num(u.email_verified)} />
          <Stat label={t('admin.users.verifiedStudents')} value={num(u.verified_students)} />
        </StatGrid>
        <Breakdown title={t('admin.users.byStatus')} rows={rows(u.by_status, tUsers)} />
        <Breakdown title={t('admin.users.byPersona')} rows={rows(u.by_persona, tPersonas)} />
      </StatsSection>
      <StatsSection id="stats-orgs" title={t('admin.orgs.title')}>
        <StatGrid>
          <Stat label={t('admin.orgs.newInRange')} value={num(stats.orgs.new_in_range)} />
          {stats.orgs.by_kind.map((k) => (
            <Stat
              key={k.kind}
              label={labelOr(tKinds, '', k.kind)}
              value={num(k.total)}
              hint={[
                t('admin.orgs.kindNew', { count: k.new_in_range }),
                ...k.by_status.map((s) => `${labelOr(tOrgStatuses, '', s.key)}: ${num(s.count)}`),
              ].join(' · ')}
            />
          ))}
        </StatGrid>
      </StatsSection>
      <StatsSection id="stats-content" title={t('admin.content.title')}>
        <StatGrid>
          <Stat label={t('admin.content.publishedInRange')} value={num(c.published_in_range)} />
          <Stat label={t('admin.content.reportsInRange')} value={num(c.reports_in_range)} />
        </StatGrid>
        <Breakdown
          title={t('admin.content.postsByStatus')}
          rows={rows(c.posts_by_status, tPosts)}
        />
        <Breakdown
          title={t('admin.content.reportsByStatus')}
          rows={rows(c.reports_by_status, tReports)}
        />
      </StatsSection>
      <StatsSection id="stats-events" title={t('admin.events.title')}>
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('admin.events.upcoming')} value={num(e.upcoming)} />
          <Stat label={t('admin.events.heldInRange')} value={num(e.held_in_range)} />
          <Stat label={t('admin.events.cancelledInRange')} value={num(e.cancelled_in_range)} />
          <Stat label={t('events.registered')} value={num(e.registered)} />
          <Stat label={t('events.checkedIn')} value={num(e.checked_in)} />
          <Stat label={t('events.attendanceRate')} value={rate(e.attendance_rate)} />
        </StatGrid>
      </StatsSection>
    </>
  );
}
