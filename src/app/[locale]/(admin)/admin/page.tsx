import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { adminTitle } from '@/features/admin/metadata';
import { adminNavGroups } from '@/features/admin/nav';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { todayIn } from '@/features/audit/filters';
import type { SearchParams } from '@/features/org/list';
import { PlatformOverview, ProductMetrics } from '@/features/stats/components/admin-stats';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { statsRange } from '@/features/stats/range';
import { readStats } from '@/features/stats/server/read';
import { Link } from '@/i18n/navigation';
import {
  type adminGetProductMetricsResponse,
  getAdminGetProductMetricsUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import {
  getGetAdminStatsUrl,
  type getAdminStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('home');

/**
 * Yönetim paneli genel bakışı (WEB-015): rolüne açık bölümler (ipucu) ve kısa açıklamaları; bölümler kart ızgarası.
 * Platform yöneticisinde başta istatistikler (WEB-049): ürün ölçümleri (BE-164 `adminGetProductMetrics`) ve operasyon
 * sayıları (BE-163 `getAdminStats`), ortak tarih aralığıyla (adreste `baslangic`/`bitis`; varsayılan Go'nun son 30
 * günü). Okuma ikincildir: Go 403 verirse (rol, MFA'sız oturum) bölüm gizlenir, sayfa düşmez.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  const showStats = canHint(ctx.roles, 'platformStats');
  const today = todayIn(new Date());
  const range = statsRange(await searchParams, today);
  const [t, tNav, stats, metrics] = await Promise.all([
    getTranslations('admin.home'),
    getTranslations('admin.nav'),
    showStats
      ? readStats<getAdminStatsResponse>((query) => getGetAdminStatsUrl(query), range)
      : null,
    showStats
      ? readStats<adminGetProductMetricsResponse>(
          (query) => getAdminGetProductMetricsUrl(query),
          range,
        )
      : null,
  ]);
  const shownRange =
    stats?.data.range ?? (metrics ? { from: metrics.data.from, to: metrics.data.to } : null);
  const groups = adminNavGroups(ctx.roles);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      {shownRange ? (
        <StatsRangeForm
          id="admin-stats-range"
          path={ADMIN_PATHS.home}
          range={shownRange}
          today={today}
          invalid={Boolean(stats?.invalid || metrics?.invalid)}
        />
      ) : null}
      {metrics ? <ProductMetrics metrics={metrics.data} /> : null}
      {stats ? (
        <PlatformOverview
          stats={stats.data}
          kvkkSecondApprovalOnly={!canHint(ctx.roles, 'dsrManage')}
        />
      ) : null}
      {groups.length === 0 ? <EmptyState title={t('noSections')} /> : null}
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`admin-group-${group.key}`} className="mb-6">
          <h2 id={`admin-group-${group.key}`}>{tNav(`groups.${group.key}`)}</h2>
          <CardList columns={3}>
            {group.items.map((item) => (
              <CardListItem key={item.key} className="relative hover:bg-accent">
                {/* Kartın tamamı tıklanır (bağlantının ::after katmanı); metin yine bağlantının adı + açıklama. */}
                <Link
                  href={item.href}
                  className="font-semibold text-primary after:absolute after:inset-0 after:rounded-lg"
                >
                  {tNav(`items.${item.key}`)}
                </Link>
                <p className="text-sm text-muted-foreground">{tNav(`descriptions.${item.key}`)}</p>
              </CardListItem>
            ))}
          </CardList>
        </section>
      ))}
    </main>
  );
}
