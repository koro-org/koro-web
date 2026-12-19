import { getLocale, getTranslations } from 'next-intl/server';

import {
  Ikincil,
  KartAkisi,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { panelKartClassName } from '@/components/koro/panel/sayfa';
import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { todayIn } from '@/features/audit/filters';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { UniversityStatsView } from '@/features/stats/components/university-stats';
import { isFiltered, NO_FILTERS, statsFilters } from '@/features/stats/filters';
import { statsRange } from '@/features/stats/range';
import {
  type UniversityFilterOptions,
  universityFilterOptions,
  universityFilterSet,
} from '@/features/stats/server/panel-filters';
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
 * takvim ayı; Go 403 → bölüm gizlenir); bölüm ve fakülte adları public dizinden. Fakülte/bölüm/kulüp süzgeçleri
 * (WEB-085, BE-190): seçenekler katalog kaydının üniversitesinden, aralık seçiciyle aynı formda.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const today = todayIn(new Date());
    const search = await searchParams;
    const range = statsRange(search, today);
    const [t, record] = await Promise.all([
      getTranslations('university.overview'),
      loadUniversityRecord(ctx.orgId),
    ]);
    // Seçenekler önce (önbellekli public dizin): listede olmayan değer Go'ya gitmez; adlar kırılımlarda da kullanılır.
    const options: UniversityFilterOptions = ctx.management
      ? await universityFilterOptions(
          statsFilters(search, 'university'),
          record?.university_id,
          (await getLocale()) as Locale,
        )
      : { filters: NO_FILTERS };
    const stats = ctx.management
      ? await readStats<getUniversityStatsResponse>(
          (query) => getGetUniversityStatsUrl(ctx.orgId, query),
          range,
          options.filters,
        )
      : null;
    const filterSet =
      stats && record ? await universityFilterSet(options, stats, range) : undefined;
    const paths = universityPanelPaths(ctx.paths.home);
    const rep = ctx.management && ctx.role !== 'career_staff';
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('title', { name: ctx.org.name })}</PanelBaslik>
          <KartAkisi className="*:my-0">
            <YalinKart className="gap-4 *:my-0">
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
                <Ikincil>{t('noRecord')}</Ikincil>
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
                    <Link
                      className={buttonVariants({ variant: 'outline' })}
                      href={ctx.paths.members}
                    >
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
                <LinkRow>
                  <Link href={paths.clubs}>{t('clubs')}</Link>
                </LinkRow>
              )}
              {ctx.platformAdmin ? (
                <LinkRow>
                  <Link href={ctx.paths.invitations}>{t('invitations')}</Link>
                </LinkRow>
              ) : (
                <Ikincil>{t('invitationsByPlatform')}</Ikincil>
              )}
            </YalinKart>
            {stats ? (
              <>
                <div className={panelKartClassName}>
                  <StatsRangeForm
                    id="university-stats-range"
                    path={ctx.paths.home}
                    range={stats.data.range}
                    today={today}
                    invalid={stats.invalid}
                    filters={filterSet}
                  />
                </div>
                <UniversityStatsView
                  stats={stats.data}
                  departments={new Map(options.departments?.map((d) => [d.value, d.label]))}
                  faculties={new Map(options.faculties?.map((f) => [f.value, f.label]))}
                  filtered={{
                    students: isFiltered(stats.applied, ['faculty_id', 'department_id']),
                    clubs: isFiltered(stats.applied, ['club_id']),
                  }}
                  links={
                    rep
                      ? { clubClaims: paths.clubClaims, offeringApprovals: paths.offeringApprovals }
                      : undefined
                  }
                />
              </>
            ) : null}
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
