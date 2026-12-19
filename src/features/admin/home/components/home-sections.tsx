import { ChevronDownIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Ikincil, IstatKutulari, YalinKart } from '@/components/koro/panel/panel-p2';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { metricView } from '@/features/stats/format';
import { Link } from '@/i18n/navigation';
import type { AuditEventDTO, ProductMetricsDTO, RangeDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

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
    <YalinKart aria-labelledby={id} className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <BolumBasligi id={id}>{title}</BolumBasligi>
        {action}
      </div>
      {children}
    </YalinKart>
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

// --- Ölçüm dönemi seçici (başlığın sağında; yalnız ölçümleri etkiler) ---

export async function RangeMenu({ range, today }: { range: RangeDTO; today: string }) {
  const [t, format] = await Promise.all([getTranslations('admin.home.range'), getFormatter()]);
  const active = activePreset(range, today);
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: 'medium',
      timeZone: 'Europe/Istanbul',
    });
  const label =
    active === null
      ? t('custom', { from: day(range.from), to: day(range.to) })
      : t('preset', { days: active });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={t('label', { current: label })}>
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

export async function HomeKpis({ metrics }: { metrics: ProductMetricsDTO }) {
  const [t, format] = await Promise.all([getTranslations('admin.home.kpis'), getFormatter()]);
  const kpis = homeKpis(metrics);
  if (kpis.length === 0) return null;
  return (
    <HomeSection id="admin-home-kpis" title={t('title')}>
      <IstatKutulari
        className="sm:grid-cols-2 xl:grid-cols-4"
        ogeler={kpis.map((metric) => {
          const view = metricView(metric);
          const value =
            view.kind === 'suppressed'
              ? t('suppressed')
              : view.kind === 'none' || view.kind === 'money'
                ? t('noData')
                : view.kind === 'ratio'
                  ? format.number(view.value, { style: 'percent', maximumFractionDigits: 1 })
                  : format.number(view.value, { maximumFractionDigits: 1 });
          const name = t(`names.${metric.metric}`);
          return {
            anahtar: metric.metric,
            ad: (
              <span className="flex items-center gap-1">
                <span className="min-w-0">{name}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="lg:panel:size-8"
                      aria-label={t('about', { name })}
                    >
                      <InfoIcon aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t(`help.${metric.metric}`)}</TooltipContent>
                </Tooltip>
              </span>
            ),
            deger: (
              <span className={cn(view.kind === 'suppressed' && 'text-base font-semibold')}>
                {value}
              </span>
            ),
          };
        })}
      />
    </HomeSection>
  );
}

// --- Son işlemler (denetimden 8 satır) ---

const OUTCOME_VARIANT = { denied: 'warning', failure: 'destructive' } as const;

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
        <Link href={ADMIN_PATHS.audit} className={baglantiClassName}>
          {t('all')}
        </Link>
      }
    >
      {rows.length === 0 ? (
        <Ikincil>{t('empty')}</Ikincil>
      ) : (
        <ol className="m-0 list-none divide-y p-0 panel-govde">
          {rows.map((e) => {
            const at = new Date(e.occurred_at);
            return (
              <li
                key={e.event_id}
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
              >
                <time
                  dateTime={e.occurred_at}
                  title={format.dateTime(at, { dateStyle: 'medium', timeStyle: 'short' })}
                  className="w-24 shrink-0 text-muted-foreground tabular-nums"
                >
                  {format.relativeTime(at, now)}
                </time>
                <span className="min-w-0">
                  {e.actor.display ?? (e.actor.user_id ? t('unknownActor') : t('system'))}
                </span>
                <code className="min-w-0 text-xs break-all">{e.action}</code>
                {e.outcome === 'success' ? null : (
                  <Badge variant={OUTCOME_VARIANT[e.outcome]}>{t(`outcomes.${e.outcome}`)}</Badge>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </HomeSection>
  );
}
