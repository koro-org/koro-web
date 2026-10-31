import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { loadClub } from '@/features/club/server/club';
import { clubPath } from '@/features/public/paths';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { todayIn } from '@/features/audit/filters';
import { ClubStatsView } from '@/features/stats/components/club-stats';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { statsRange } from '@/features/stats/range';
import { readStats } from '@/features/stats/server/read';
import { Link } from '@/i18n/navigation';
import {
  getGetClubStatsUrl,
  type getClubStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = orgTitle('overview');

/**
 * Kulüp paneli genel bakış: katalog özeti, sık işler (bağlantılar yalnız kolaylık; yetki Go'da) ve yönetim rolünde
 * istatistikler (WEB-049, BE-163 `getClubStats`; varsayılan son 12 takvim ayı). İstatistik okuması ikincil: düz üyede
 * Go 403, hassas kulüpte platform personeline 404 → bölüm gizlenir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const today = todayIn(new Date());
    const range = statsRange(await searchParams, today);
    const [t, tClubs, club, stats] = await Promise.all([
      getTranslations('club.overview'),
      getTranslations('clubs'),
      loadClub(ctx.orgId),
      ctx.management
        ? readStats<getClubStatsResponse>((query) => getGetClubStatsUrl(ctx.orgId, query), range)
        : null,
    ]);
    const c = club.data;
    return (
      <main id="main">
        <h1>{t('title', { name: ctx.org.name })}</h1>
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
                href={{ pathname: ctx.paths.members, query: { [STATUS_PARAM]: 'pending' } }}
              >
                {t('pendingRequests')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.newEvent}>
                {t('newEvent')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.profile}>
                {t('editProfile')}
              </Link>
            </li>
          </ul>
        ) : null}
        {ctx.org.status === 'active' ? (
          <p>
            <Link href={clubPath(ctx.org.slug)}>{t('publicPage')}</Link>
          </p>
        ) : null}
        {stats ? (
          <>
            <StatsRangeForm
              id="club-stats-range"
              path={ctx.paths.home}
              range={stats.data.range}
              today={today}
              invalid={stats.invalid}
            />
            <ClubStatsView stats={stats.data} ctx={ctx} />
          </>
        ) : null}
      </main>
    );
  });
}
