import { ArrowRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { tamSayi } from '@/components/koro/grafik/sayi';
import { Ikincil, YalinKart } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, BolumBasligi } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { MetricDTO, PlatformStats } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { clubChart, shareOf, studentChart } from '../charts';
import { CLUBS_HREF, type HomeHref } from '../home';
import type { Settled } from '../server/read';
import { HomeSectionError } from './home-sections';

/**
 * Genel bakışın iki grafiği (WEB-198; WEB-197 tasarımı §3.3): "Öğrenciler" ve "Kulüpler". Çubuklar şirket panelinin
 * `CubukListesi`'dir. Dönem seçici bu grafikleri değiştirmez: üstteki not bunu söyler, son 30 günü sayan satırların
 * adında dönem yazar. Sayıların kuralları `charts.ts`'te.
 */
export async function HomeCharts({
  current,
  period30,
  stats,
}: {
  /** Dört sayıyla aynı yanıtın anlık ölçümleri. */
  current: readonly MetricDTO[];
  /** Son 30 günün dönem ölçümleri; `null` değer = Go 403/404. */
  period30: Settled<readonly MetricDTO[] | null>;
  stats: Settled<PlatformStats | null>;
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
        />
      </div>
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
}: {
  current: readonly MetricDTO[];
  upcoming: number | null;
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
            ]}
          />
        </>
      )}
      {upcoming === null ? null : <Ikincil>{t('upcoming', { count: upcoming })}</Ikincil>}
    </ChartCard>
  );
}
