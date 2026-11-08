import { getTranslations } from 'next-intl/server';

import { Stat, StatGrid } from '@/components/ui/stat';
import { STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import type {
  KeyCount,
  MetricDTO,
  PlatformStats,
  ProductMetricsDTO,
} from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { labelOr, metricFraction, metricView, splitNorthStar } from '../format';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Yönetim ana sayfasının istatistikleri (WEB-049): ürün ölçümleri (BE-164 `adminGetProductMetrics`; kuzey yıldızı
 * başta, dönem ve anlık ölçümler ayrı) ve operasyon sayıları (BE-163 `getAdminStats`: kuyruklar (BE-192 KVKK ve öğrenci belgesi dahil), kullanıcılar,
 * kurumlar, içerik, etkinlikler). İkisi de yalnız platform yöneticisine açık; okunamayan bölüm (`null`) çizilmez.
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
 * `kvkkSecondApprovalOnly`: ipucu (dpo olmayan platform yöneticisi); Go bu kişiye yalnız ikinci onay bekleyen KVKK
 * başvurularını sayar (BE-192, 03 k32), etiket bunu söyler.
 */
export async function PlatformOverview({
  stats,
  kvkkSecondApprovalOnly = false,
}: {
  stats: PlatformStats;
  kvkkSecondApprovalOnly?: boolean;
}) {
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
  const q = stats.queues;
  const queues = [
    {
      key: 'orgReviews',
      value: q.org_reviews,
      href: { pathname: ADMIN_PATHS.orgs, query: { [STATUS_PARAM]: 'pending_review' } },
    },
    {
      key: 'clubClaims',
      value: q.club_claims,
      href: { pathname: ADMIN_PATHS.clubClaims, query: { [STATUS_PARAM]: 'pending' } },
    },
    { key: 'contentReports', value: q.content_reports, href: { pathname: ADMIN_PATHS.reports } },
    // BE-192: o kuyruğu işleyemeyen çağırana `null` (satır gizlenir); 0 gösterilir.
    {
      key: kvkkSecondApprovalOnly ? 'kvkkRequestsSecondApproval' : 'kvkkRequests',
      value: q.kvkk_requests,
      href: ADMIN_PATHS.dataRequests,
    },
    {
      key: 'studentDocuments',
      value: q.student_documents,
      href: ADMIN_PATHS.eduVerifications,
    },
  ] as const;
  const u = stats.users;
  const e = stats.events;
  const c = stats.content;
  return (
    <>
      <StatsSection id="stats-queues" title={t('admin.queues.title')}>
        <StatGrid className="lg:grid-cols-3">
          {queues.map((item) =>
            item.value === null ? null : (
              <Stat
                key={item.key}
                label={t(`admin.queues.${item.key}`)}
                value={num(item.value)}
                hint={<Link href={item.href}>{t('admin.queues.open')}</Link>}
              />
            ),
          )}
        </StatGrid>
      </StatsSection>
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
