import { getTranslations } from 'next-intl/server';

import { KartAkisi, PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { panelKartClassName } from '@/components/koro/panel/sayfa';
import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { loadClub } from '@/features/club/server/club';
import { ClubPriorities } from '@/features/club/components/club-priorities';
import { loadNextEvent } from '@/features/club/server/overview';
import { clubPath } from '@/features/public/paths';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { type SearchParams } from '@/features/org/list';
import { todayIn } from '@/features/audit/filters';
import { ClubStatsView } from '@/features/stats/components/club-stats';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { statsFilters } from '@/features/stats/filters';
import { statsRange } from '@/features/stats/range';
import { clubFilterSet } from '@/features/stats/server/panel-filters';
import { readStats } from '@/features/stats/server/read';
import { Link } from '@/i18n/navigation';
import {
  getGetClubStatsUrl,
  type getClubStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = orgTitle('overview');

/**
 * Kulüp paneli genel bakış: yönetim rolünde önce sıradaki etkinlik ve bekleyen katılma talepleri (WEB-177,
 * `kulup-panel`; istatistik döneminden bağımsız), sonra katalog özeti, sık işler (bağlantılar yalnız kolaylık; yetki
 * Go'da) ve istatistikler (WEB-049, BE-163 `getClubStats`; varsayılan son 12 takvim ayı). İstatistik okuması ikincil:
 * düz üyede Go 403, hassas kulüpte platform personeline 404 → bölüm gizlenir, talep sayısı da (bağlantı kalır). Etkinlik
 * seçimi (WEB-085, BE-190 `event_id`): dönemin etkinliklerinden biri, aralık seçiciyle aynı formda; yalnız etkinlik
 * kartı daralır.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const now = new Date();
    const today = todayIn(now);
    const search = await searchParams;
    const range = statsRange(search, today);
    const [t, tClubs, club, stats, next] = await Promise.all([
      getTranslations('club.overview'),
      getTranslations('clubs'),
      loadClub(ctx.orgId),
      ctx.management
        ? readStats<getClubStatsResponse>(
            (query) => getGetClubStatsUrl(ctx.orgId, query),
            range,
            statsFilters(search, 'club'),
          )
        : null,
      ctx.management ? loadNextEvent(ctx.orgId, now) : null,
    ]);
    const filterSet = stats ? await clubFilterSet(stats.data, stats, range) : null;
    const c = club.data;
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik
            sag={
              ctx.management ? (
                <Link className={buttonVariants()} href={ctx.paths.newEvent}>
                  {t('newEvent')}
                </Link>
              ) : null
            }
          >
            {t('title', { name: ctx.org.name })}
          </PanelBaslik>
          <KartAkisi className="*:my-0">
            {ctx.management ? (
              <ClubPriorities
                paths={ctx.paths}
                next={next}
                pending={stats ? stats.data.members.pending_requests : null}
                joinPolicy={c.join_policy}
                now={now}
              />
            ) : null}
            <YalinKart className="gap-4 *:my-0">
              <DescriptionList>
                <dt>{tClubs('university')}</dt>
                <dd>{c.university.name}</dd>
                <dt>{tClubs('category')}</dt>
                <dd>
                  {tClubs.has(`categories.${c.category}` as never)
                    ? tClubs(`categories.${c.category}` as never)
                    : c.category}
                </dd>
                <dt>{tClubs('joinPolicy')}</dt>
                <dd>{tClubs(`joinPolicies.${c.join_policy}`)}</dd>
                <dt>{t('members')}</dt>
                <dd>
                  {c.membership_private
                    ? t('membershipPrivate')
                    : c.member_count === null
                      ? t('fewMembers')
                      : tClubs('members', { count: c.member_count })}
                </dd>
              </DescriptionList>
              {ctx.management ? (
                <ul className={actionBarClassName}>
                  <li>
                    <Link
                      className={buttonVariants({ variant: 'outline' })}
                      href={ctx.paths.profile}
                    >
                      {t('editProfile')}
                    </Link>
                  </li>
                </ul>
              ) : null}
              {ctx.org.status === 'active' ? (
                <LinkRow>
                  <Link href={clubPath(ctx.org.slug)}>{t('publicPage')}</Link>
                </LinkRow>
              ) : null}
            </YalinKart>
            {stats ? (
              <>
                <div className={panelKartClassName}>
                  <StatsRangeForm
                    id="club-stats-range"
                    path={ctx.paths.home}
                    range={stats.data.range}
                    today={today}
                    invalid={stats.invalid}
                    filters={filterSet ?? undefined}
                  />
                </div>
                <ClubStatsView stats={stats.data} ctx={ctx} eventId={stats.applied.event_id} />
              </>
            ) : null}
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
