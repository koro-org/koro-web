import { ArrowRightIcon } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { CizgiGrafigi } from '@/components/koro/grafik/cizgi-grafigi';
import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { GrafikTablosu } from '@/components/koro/grafik/grafik';
import { tamSayi } from '@/components/koro/grafik/sayi';
import { Ikincil, YalinKart } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, BolumBasligi } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { MetricDTO, PlatformStats, WeeklyCountDTO } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  CHART_WEEKS,
  clubChart,
  shareOf,
  studentChart,
  weeklyChart,
  type WeekPoint,
  weekSegments,
} from '../charts';
import { CLUBS_HREF, type HomeHref } from '../home';
import type { Settled } from '../server/read';
import { HomeSectionError } from './home-sections';

/**
 * Genel bakışın grafikleri (WEB-198, WEB-202; WEB-197 tasarımı §3.3): "Öğrenciler", "Kulüpler" ve altlarında aktif
 * öğrencinin 12 haftalık çizgisi (en az 4 haftalık ölçüm varsa). Çubuklar şirket panelinin
 * `CubukListesi`'dir. Dönem seçici bu grafikleri değiştirmez: üstteki not bunu söyler, son 30 günü sayan satırların
 * adında dönem yazar. Sayıların kuralları `charts.ts`'te.
 */
export async function HomeCharts({
  current,
  period30,
  stats,
  weekly,
  today,
}: {
  /** Dört sayıyla aynı yanıtın anlık ölçümleri. */
  current: readonly MetricDTO[];
  /** Son 30 günün dönem ölçümleri; `null` değer = Go 403/404. */
  period30: Settled<readonly MetricDTO[] | null>;
  stats: Settled<PlatformStats | null>;
  /** Haftalık gece ölçümleri; vermeyen eski sunucuda yok. */
  weekly?: readonly WeeklyCountDTO[];
  today: string;
}) {
  const t = await getTranslations('admin.home.charts');
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Ikincil>{t('period')}</Ikincil>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <StudentsCard current={current} period30={period30} stats={stats} />
        <ClubsCard
          current={current}
          upcoming={stats.ok ? (stats.value?.events.upcoming ?? null) : null}
          held={
            stats.ok
              ? ((stats.value as Partial<PlatformStats> | null)?.clubs?.active_in_range ?? null)
              : null
          }
        />
      </div>
      <WeeklyCard weekly={weekly} today={today} />
    </div>
  );
}

function ChartCard({
  id,
  title,
  href,
  link,
  children,
}: {
  id: string;
  title: string;
  href: HomeHref;
  link: string;
  children: ReactNode;
}) {
  return (
    <YalinKart aria-labelledby={id} className="gap-4 lg:px-6 lg:py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <BolumBasligi id={id}>{title}</BolumBasligi>
        <Link
          href={href}
          className={cn(baglantiClassName, 'gap-2 text-sm no-underline hover:underline')}
        >
          {link}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {children}
    </YalinKart>
  );
}

const Sentence = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">{children}</p>
);

const n = (chunks: ReactNode) => <strong className="font-bold tabular-nums">{chunks}</strong>;

async function StudentsCard({
  current,
  period30,
  stats,
}: {
  current: readonly MetricDTO[];
  period30: Settled<readonly MetricDTO[] | null>;
  stats: Settled<PlatformStats | null>;
}) {
  const t = await getTranslations('admin.home.charts.students');
  const card = (children: ReactNode) => (
    <ChartCard
      id="admin-home-students"
      title={t('title')}
      href={ADMIN_PATHS.users}
      link={t('open')}
    >
      {children}
    </ChartCard>
  );
  if (!stats.ok || !period30.ok) {
    const failed = !stats.ok ? stats : (period30 as { requestId?: string });
    return card(<HomeSectionError requestId={failed.requestId} />);
  }
  const chart = studentChart(current, period30.value ?? [], stats.value);
  if (chart.rows.length === 0) return null;
  if (chart.empty) return card(<Sentence>{t('empty')}</Sentence>);
  const s = chart.summary;
  return card(
    <>
      {s ? (
        <Sentence>
          {s.accounts === null ? null : <>{t.rich('accounts', { count: s.accounts, n })} </>}
          {s.verified === 0
            ? t('noneVerified')
            : t.rich(`active.${shareOf(s.active, s.verified)}`, {
                verified: s.verified,
                active: s.active,
                n,
              })}
        </Sentence>
      ) : null}
      <CubukListesi
        baslik={t('title')}
        baslikGizli
        tablo={{ ad: t('table.name'), deger: t('table.count') }}
        satirlar={chart.rows.map(({ key, count }) => ({
          anahtar: key,
          ad: t(`rows.${key}`),
          deger: count,
        }))}
      />
      <Ikincil>{t('scope')}</Ikincil>
    </>,
  );
}

async function ClubsCard({
  current,
  upcoming,
  held,
}: {
  current: readonly MetricDTO[];
  upcoming: number | null;
  /** Son 30 günde etkinlik yapan kulüp (hassaslar hariç); okunamadıysa `null`. */
  held: number | null;
}) {
  const t = await getTranslations('admin.home.charts.clubs');
  const chart = clubChart(current);
  if (!chart) return null;
  const { total, approved } = chart;
  return (
    <ChartCard id="admin-home-clubs" title={t('title')} href={CLUBS_HREF} link={t('open')}>
      {total === 0 ? (
        <>
          <Sentence>{t('empty')}</Sentence>
          <Link
            href={ADMIN_PATHS.newClub}
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
          >
            {t('add')}
          </Link>
        </>
      ) : (
        <>
          <Sentence>
            {t.rich(`approved.${shareOf(approved, total)}`, { total, approved, n })}
          </Sentence>
          <CubukListesi
            baslik={t('title')}
            baslikGizli
            tablo={{ ad: t('table.name'), deger: t('table.count') }}
            satirlar={[
              { anahtar: 'total', ad: t('rows.total'), deger: tamSayi(total) },
              { anahtar: 'approved', ad: t('rows.approved'), deger: tamSayi(approved) },
              ...(held === null
                ? []
                : [{ anahtar: 'held', ad: t('rows.held'), deger: tamSayi(held) }]),
            ]}
          />
          {held === null ? null : <Ikincil>{t('scope')}</Ikincil>}
        </>
      )}
      {upcoming === null ? null : <Ikincil>{t('upcoming', { count: upcoming })}</Ikincil>}
    </ChartCard>
  );
}

/** Aktif öğrenci, son 12 hafta. Ölçümün olmadığı hafta boş kalır, 10'dan az kişi taralı görünür; ikisi de 0 değildir. */
async function WeeklyCard({
  weekly,
  today,
}: {
  weekly?: readonly WeeklyCountDTO[];
  today: string;
}) {
  const chart = weeklyChart(weekly, today);
  if (!chart) return null;
  const [t, tValue, format] = await Promise.all([
    getTranslations('admin.home.charts.weekly'),
    getTranslations('koro.grafik.sayi'),
    getFormatter(),
  ]);
  const { weeks, now, first } = chart;
  const last = weeks.length - 1;
  const week = ({ weekStart }: WeekPoint, i: number) =>
    i === last
      ? t('thisWeek')
      : t('weekOf', {
          date: format.dateTime(new Date(`${weekStart}T12:00:00Z`), {
            day: 'numeric',
            month: 'long',
            timeZone: 'Europe/Istanbul',
          }),
        });
  const value = (point: WeekPoint) =>
    point.kind === 'count'
      ? format.number(point.count)
      : point.kind === 'hidden'
        ? tValue('esikAlti')
        : t('none');
  return (
    <ChartCard id="admin-home-weekly" title={t('title')} href={ADMIN_PATHS.users} link={t('open')}>
      {now === null ? null : (
        <Sentence>
          {t.rich('now', { count: now, n })}
          {first ? <> {t.rich('first', { count: first.count, weeks: first.weeksAgo, n })}</> : null}
        </Sentence>
      )}
      <CizgiGrafigi
        baslik={t('chart')}
        etiket={t('label', { weeks: CHART_WEEKS })}
        enSag={last}
        sayi={(count) => format.number(count)}
        uclar={[week(weeks[0]!, 0), t('thisWeek')]}
        seriler={[
          {
            anahtar: 'aktif',
            ad: t('title'),
            parcalar: weekSegments(weeks),
            isaret: now === null ? undefined : { x: last, y: now, metin: format.number(now) },
          },
        ]}
        esikAlti={{
          ad: tValue('esikAlti'),
          yerler: weeks.flatMap((point, x) => (point.kind === 'hidden' ? [x] : [])),
        }}
        not={weeks.some((point) => point.kind === 'none') ? t('gaps') : undefined}
        tablo={
          <GrafikTablosu
            baslik={t('chart')}
            sutunlar={[t('table.week'), t('table.count')]}
            satirlar={weeks.map((point, i) => ({ ad: week(point, i), degerler: [value(point)] }))}
          />
        }
      />
      <Ikincil>{t('scope')}</Ikincil>
    </ChartCard>
  );
}
