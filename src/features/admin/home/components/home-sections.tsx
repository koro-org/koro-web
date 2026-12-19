import { ArrowRightIcon, ChevronDownIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, BolumBasligi } from '@/components/koro/panel/sayfa';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Notice } from '@/components/ui/notice';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { metricView } from '@/features/stats/format';
import { Link } from '@/i18n/navigation';
import type { AuditEventDTO, ProductMetricsDTO, RangeDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';
import type messages from '@/messages/tr.json';

import { financeTasks } from '../finance';
import {
  activePreset,
  type HomeAlert,
  type HomeHref,
  homeKpis,
  presetHref,
  RANGE_PRESETS,
} from '../home';

/**
 * Genel bakışın bölümleri (WEB-102, 07 §4.7 PA; sunucu bileşenleri). Bölüm başlığı tek satır, altında paragraf yok;
 * bölüm yalnız verisi varsa çizilir. Okunamayan bölüm yerinde "Yüklenemedi." der (`HomeSectionError`, 07 §4.10).
 */

export function HomeSection({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <BolumBasligi id={id}>{title}</BolumBasligi>
        {action}
      </div>
      {children}
    </section>
  );
}

export async function FinanceWork({ roles }: { roles: readonly string[] }) {
  const tasks = financeTasks(roles);
  if (tasks.length === 0) return null;
  const t = await getTranslations('admin.home.finance');
  return (
    <HomeSection id="admin-home-finance" title={t('title')}>
      <ul className="m-0 list-none divide-y border-y p-0">
        {tasks.map(({ key, href }) => (
          <li key={key}>
            <Link
              href={href}
              className="flex min-h-14 items-center justify-between gap-4 py-3 font-semibold text-primary hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t(key)}
              <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

/** Bölüm hatası: yerinde kalır, aynı sayfaya "Tekrar dene"; istek kimliği küçük ve seçilebilir. */
export async function HomeSectionError({ requestId }: { requestId?: string }) {
  const t = await getTranslations('admin.home.error');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-4 py-3 text-sm">
      <span>{t('message')}</span>
      <Link href={ADMIN_PATHS.home} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        {t('retry')}
      </Link>
      {requestId ? (
        <span className="text-xs text-muted-foreground select-all">
          {t('requestId', { id: requestId })}
        </span>
      ) : null}
    </div>
  );
}

// --- Ölçüm dönemi seçici (yalnız dönem ölçümleri) ---

export async function RangeMenu({ range, today }: { range: RangeDTO; today: string }) {
  const [t, format] = await Promise.all([getTranslations('admin.home.range'), getFormatter()]);
  const active = activePreset(range, today);
  const dates = format.dateTimeRange(
    new Date(`${range.from}T12:00:00Z`),
    new Date(`${range.to}T12:00:00Z`),
    { dateStyle: 'long', timeZone: 'Europe/Istanbul' },
  );
  const label = active === null ? dates : t('preset', { days: active });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('label', { current: label })}
            aria-describedby={active === null ? undefined : 'admin-period-dates'}
          >
            {label}
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {RANGE_PRESETS.map((days) => (
            <DropdownMenuItem key={days} asChild>
              <Link
                href={presetHref(days, today)}
                aria-current={days === active ? 'page' : undefined}
              >
                {t('preset', { days })}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {active === null ? null : (
        <span
          id="admin-period-dates"
          className="panel-govde-kucuk font-medium text-muted-foreground @max-sm:order-last @max-sm:basis-full"
        >
          {dates}
        </span>
      )}
    </>
  );
}

// --- Uyarılar (yalnız varsa) ---

export async function HomeAlerts({ alerts }: { alerts: readonly HomeAlert[] }) {
  if (alerts.length === 0) return null;
  const t = await getTranslations('admin.home.alerts');
  const text = (alert: HomeAlert) => t(alert.kind, { count: alert.count });
  return (
    <HomeSection id="admin-home-alerts" title={t('title')}>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {alerts.map((alert) => (
          <li key={alert.kind}>
            <Notice variant="warning" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">{text(alert)}</span>
              <AlertLink href={alert.href}>{t('open')}</AlertLink>
            </Notice>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

function AlertLink({ href, children }: { href: HomeHref; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-semibold text-current underline underline-offset-2 lg:min-h-8"
    >
      {children}
    </Link>
  );
}

// --- Ölçümler (dört KPI) ---

export async function HomeKpis({ metrics, today }: { metrics: ProductMetricsDTO; today: string }) {
  const [t, format] = await Promise.all([getTranslations('admin.home.kpis'), getFormatter()]);
  const groups = homeKpis(metrics);
  return (
    <section
      aria-label={t('title')}
      className={cn('grid gap-y-6', groups.current.length > 0 && 'md:grid-cols-2')}
    >
      {(['period', 'current'] as const).map((group) => {
        const items = groups[group];
        const current = group === 'current';
        if (current && items.length === 0) return null;
        const about = t('about', { name: t(group) });
        return (
          <div
            key={group}
            role="group"
            aria-labelledby={`admin-kpis-${group}`}
            className={cn(
              'flex min-w-0 flex-col gap-3 lg:gap-5',
              current
                ? 'md:border-l md:pl-6 xl:pl-10'
                : groups.current.length > 0 && 'md:pr-6 xl:pr-10',
            )}
          >
            <div className="@container flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1">
              <BolumBasligi id={`admin-kpis-${group}`} className={current ? undefined : 'sr-only'}>
                {t(group)}
              </BolumBasligi>
              {current ? null : <RangeMenu range={metrics} today={today} />}
              {items.length > 0 ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={about}
                      className="text-muted-foreground"
                    >
                      <InfoIcon aria-hidden="true" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent aria-label={about} collisionPadding={16}>
                    <dl className="m-0 grid gap-3 text-sm">
                      {items.map(({ metric }) => (
                        <div key={metric}>
                          <dt className="font-semibold">{t(`names.${metric}`)}</dt>
                          <dd className="mt-1 text-muted-foreground">{t(`help.${metric}`)}</dd>
                        </div>
                      ))}
                    </dl>
                  </PopoverContent>
                </Popover>
              ) : null}
            </div>
            {items.length === 0 ? (
              <Ikincil>{t('noData')}</Ikincil>
            ) : (
              <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,120px),1fr))] gap-4">
                {items.map((metric) => {
                  const view = metricView(metric);
                  const value =
                    view.kind === 'suppressed'
                      ? t('suppressed')
                      : view.kind === 'none' || view.kind === 'money'
                        ? t('noData')
                        : view.kind === 'ratio'
                          ? format.number(view.value, {
                              style: 'percent',
                              maximumFractionDigits: 1,
                            })
                          : format.number(view.value, { maximumFractionDigits: 1 });
                  return (
                    <div key={metric.metric} className="flex min-w-0 flex-col gap-1.5">
                      <dt className="text-[13px] font-medium text-muted-foreground lg:text-sm">
                        {t(`names.${metric.metric}`)}
                      </dt>
                      <dd
                        className={cn(
                          'mt-auto mb-0 text-2xl leading-8 font-bold tracking-tight tabular-nums',
                          view.kind === 'suppressed' && 'text-xl',
                        )}
                      >
                        {value}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </div>
        );
      })}
    </section>
  );
}

// --- Son işlemler (denetimden 8 satır) ---

const OUTCOME_VARIANT = { denied: 'warning', failure: 'destructive' } as const;
type RecentAction = keyof typeof messages.admin.home.recent.actions;

export async function RecentActivity({
  rows,
  now = new Date(),
}: {
  rows: readonly AuditEventDTO[];
  /** Göreli zamanın tabanı (test sabitler). */
  now?: Date;
}) {
  const [t, format] = await Promise.all([getTranslations('admin.home.recent'), getFormatter()]);
  return (
    <HomeSection
      id="admin-home-recent"
      title={t('title')}
      action={
        <Link
          href={ADMIN_PATHS.audit}
          className={cn(baglantiClassName, 'gap-2 no-underline hover:underline')}
        >
          {t('all')}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <Ikincil>{t('empty')}</Ikincil>
      ) : (
        <ol className="m-0 list-none divide-y border-t p-0 panel-govde">
          {rows.map(({ event_id, occurred_at, action, outcome, actor }) => {
            const at = new Date(occurred_at);
            const key = action.replaceAll('.', '_') as RecentAction;
            // Başarısız bir denemeyi tamamlanmış işlem gibi anlatma. Yeni kodlar da asıl adıyla ayrıntıda kalır.
            const label = t.has(`actions.${key}`)
              ? t(`actions.${key}`, { outcome })
              : t('other', { outcome });
            return (
              <li key={event_id}>
                <details className="group">
                  <summary className="grid min-h-14 cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[1fr_auto_auto] [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                      {label}
                      {outcome === 'success' ? null : (
                        <Badge variant={OUTCOME_VARIANT[outcome]}>{t(`outcomes.${outcome}`)}</Badge>
                      )}
                    </span>
                    <time
                      dateTime={occurred_at}
                      className="panel-govde-kucuk text-muted-foreground tabular-nums max-sm:col-start-1"
                    >
                      {format.relativeTime(at, now)}
                    </time>
                    <ChevronDownIcon
                      aria-hidden="true"
                      className="size-4 text-muted-foreground group-open:rotate-180 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1"
                    />
                  </summary>
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 pb-4 text-muted-foreground">
                    <span>
                      {actor.display?.trim()
                        ? t('actor', { name: actor.display })
                        : t('unknownActor')}
                    </span>
                    <time dateTime={occurred_at}>
                      {format.dateTime(at, { dateStyle: 'long', timeStyle: 'medium' })}
                    </time>
                    <code className="min-w-0 text-xs break-all">{action}</code>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </HomeSection>
  );
}
