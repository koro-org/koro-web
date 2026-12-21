import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { BolumHatasi } from '@/components/koro/panel/bolum-hatasi';
import { bolumHatasiMi } from '@/components/koro/panel/hata';
import {
  KartAkisi,
  KartIskeletleri,
  PanelBaslik,
  PanelSayfa,
} from '@/components/koro/panel/panel-p2';
import { panelKartClassName } from '@/components/koro/panel/sayfa';
import { todayIn } from '@/features/audit/filters';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { type OrgContext, openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { ClubStatsView } from '@/features/stats/components/club-stats';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { statsFilters } from '@/features/stats/filters';
import { statsRange } from '@/features/stats/range';
import { clubFilterSet } from '@/features/stats/server/panel-filters';
import { readStats } from '@/features/stats/server/read';
import {
  getGetClubStatsUrl,
  type getClubStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = orgTitle('results');

/**
 * Kulüp paneli Sonuçlar (WEB-197; içerik WEB-049 ve WEB-085'ten): dönem ve etkinlik seçimi, üyeler, etkinlikler,
 * sponsorluk siparişleri (`getClubStats`, varsayılan son 12 takvim ayı). Sayfanın kendisi bu okumadır: Go 403 →
 * erişim ekranı, 404 (hassas kulüpte platform personeli) → bulunamadı.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  const [t, tNav] = await Promise.all([
    getTranslations('company.insights'),
    getTranslations('org.nav.items'),
  ]);
  return (
    <Suspense
      fallback={
        <main id="main" aria-busy="true">
          <PanelSayfa>
            <PanelBaslik>{tNav('results')}</PanelBaslik>
            <KartIskeletleri adet={3} label={t('yukleniyor')} />
          </PanelSayfa>
        </main>
      }
    >
      <Sonuclar ctx={ctx} search={searchParams} />
    </Suspense>
  );
}

async function Sonuclar({ ctx, search }: { ctx: OrgContext; search: Promise<SearchParams> }) {
  return guardOrgPage(async () => {
    const tNav = await getTranslations('org.nav.items');
    const query = await search;
    const today = todayIn(new Date());
    const range = statsRange(query, today);
    const sayfa = (govde: ReactNode) => (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{tNav('results')}</PanelBaslik>
          {govde}
        </PanelSayfa>
      </main>
    );
    let stats;
    try {
      stats = await readStats<getClubStatsResponse>(
        (q) => getGetClubStatsUrl(ctx.orgId, q),
        range,
        statsFilters(query, 'club'),
        [],
      );
    } catch (error) {
      if (!bolumHatasiMi(error)) throw error;
      return sayfa(<BolumHatasi error={error} />);
    }
    return sayfa(
      <KartAkisi className="*:my-0">
        <div className={panelKartClassName}>
          <StatsRangeForm
            id="club-stats-range"
            path={ctx.paths.results}
            range={stats.data.range}
            today={today}
            invalid={stats.invalid}
            filters={await clubFilterSet(stats.data, stats, range)}
          />
        </div>
        <ClubStatsView stats={stats.data} ctx={ctx} eventId={stats.applied.event_id} />
      </KartAkisi>,
    );
  });
}
