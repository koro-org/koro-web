import { getLocale, getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { todayIn } from '@/features/audit/filters';
import { loadDepartments } from '@/features/profile/catalog';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { UniversityStatsView } from '@/features/stats/components/university-stats';
import { statsRange } from '@/features/stats/range';
import { readStats } from '@/features/stats/server/read';
import { loadUniversityRecord } from '@/features/university/server/university';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import {
  getGetUniversityStatsUrl,
  type getUniversityStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';
import { universityPanelPaths } from '@/lib/routes';

export const generateMetadata = orgTitle('overview');

/**
 * Üniversite paneli genel bakış (WEB-014): katalog kaydı (public `listUniversities`) ve sık işler. Bağlantılar yalnız
 * kolaylık: temsilci (`university_rep`) teklif onayı, sahiplik talepleri, üyeler ve denetim kaydını görür; kariyer
 * merkezine (`career_staff`) bunlar kapalıdır (03 k-cs). Davetleri yalnız platform yöneticisi yönetir (03 k5).
 * Üniversite rolünde (kariyer merkezi dahil) istatistikler (WEB-049, BE-163 `getUniversityStats`; varsayılan son 12
 * takvim ayı; Go 403 → bölüm gizlenir); bölüm adları public dizinden (`loadDepartments`).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const today = todayIn(new Date());
    const range = statsRange(await searchParams, today);
    const [t, record, stats] = await Promise.all([
      getTranslations('university.overview'),
      loadUniversityRecord(ctx.orgId),
      ctx.management
        ? readStats<getUniversityStatsResponse>(
            (query) => getGetUniversityStatsUrl(ctx.orgId, query),
            range,
          )
        : null,
    ]);
    const departments =
      stats && record && stats.data.students.by_department.length > 0
        ? await loadDepartments(record.university_id, (await getLocale()) as Locale)
        : [];
    const paths = universityPanelPaths(ctx.paths.home);
    const rep = ctx.management && ctx.role !== 'career_staff';
    return (
      <main id="main">
        <h1>{t('title', { name: ctx.org.name })}</h1>
        {record ? (
          <DescriptionList>
            {record.short_name ? (
              <>
                <dt>{t('shortName')}</dt>
                <dd>{record.short_name}</dd>
              </>
            ) : null}
            <dt>{t('city')}</dt>
            <dd>{record.city}</dd>
            <dt>{t('type')}</dt>
            <dd>{t(`types.${record.type}`)}</dd>
          </DescriptionList>
        ) : (
          <p>{t('noRecord')}</p>
        )}
        {rep ? (
          <ul className={actionBarClassName}>
            <li>
              <Link
                className={buttonVariants({ variant: 'outline' })}
                href={paths.offeringApprovals}
              >
                {t('offeringApprovals')}
              </Link>
            </li>
            <li>
              <Link
                className={buttonVariants({ variant: 'outline' })}
                href={{ pathname: paths.clubClaims, query: { [STATUS_PARAM]: 'pending' } }}
              >
                {t('clubClaims')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={paths.clubs}>
                {t('clubs')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.members}>
                {t('members')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={paths.audit}>
                {t('audit')}
              </Link>
            </li>
          </ul>
        ) : (
          <p>
            <Link href={paths.clubs}>{t('clubs')}</Link>
          </p>
        )}
        {ctx.platformAdmin ? (
          <p>
            <Link href={ctx.paths.invitations}>{t('invitations')}</Link>
          </p>
        ) : (
          <p>{t('invitationsByPlatform')}</p>
        )}
        {stats ? (
          <>
            <StatsRangeForm
              id="university-stats-range"
              path={ctx.paths.home}
              range={stats.data.range}
              today={today}
              invalid={stats.invalid}
            />
            <UniversityStatsView
              stats={stats.data}
              departments={new Map(departments.map((d) => [d.departmentId, d.name]))}
              links={
                rep
                  ? { clubClaims: paths.clubClaims, offeringApprovals: paths.offeringApprovals }
                  : undefined
              }
            />
          </>
        ) : null}
      </main>
    );
  });
}
