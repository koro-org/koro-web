import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { EntitlementAvailability } from '@/features/entitlements/components/availability';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { companyPath } from '@/features/public/paths';
import { todayIn } from '@/features/audit/filters';
import type { SearchParams } from '@/features/org/list';
import { CompanyStatsView } from '@/features/stats/components/company-stats';
import { StatsRangeForm } from '@/features/stats/components/parts';
import { statsRange } from '@/features/stats/range';
import { readStats } from '@/features/stats/server/read';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import {
  getGetCompanyStatsUrl,
  type getCompanyStatsResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

export const generateMetadata = orgTitle('overview');

/**
 * Şirket paneli genel bakış (WEB-013): şirket özeti, kullanılabilir haklar (`listOrgEntitlements.available`; rolü
 * olmayan üyede Go 403 → özet gösterilmez) ve sık işler (bağlantılar kolaylık; yetki Go'da). İncelemedeki şirkette
 * (`pending_review`, WEB-036) neyin onayı beklediği ve bu sürede tamamlanabilecekler yazılır. Yönetim rolünde
 * istatistikler (WEB-049, BE-163 `getCompanyStats`; varsayılan son 30 gün; Go 403/404 → bölüm gizlenir).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const today = todayIn(new Date());
    const range = statsRange(await searchParams, today);
    const [t, tSize, entitlements, stats] = await Promise.all([
      getTranslations('company.overview'),
      getTranslations('companies.sizeBands'),
      fetchMine<listOrgEntitlementsResponse>(getListOrgEntitlementsUrl(ctx.orgId, { limit: 1 }), {
        missing: [403],
      }),
      ctx.management
        ? readStats<getCompanyStatsResponse>(
            (query) => getGetCompanyStatsUrl(ctx.orgId, query),
            range,
          )
        : null,
    ]);
    const company = ctx.org.company;
    const size = company?.size_band;
    const p = ctx.paths.company;
    return (
      <main id="main">
        <h1>{t('title', { name: ctx.org.name })}</h1>
        {ctx.org.status === 'pending_review' ? (
          <SectionCard
            aria-labelledby="company-pending-title"
            className="border-warning-foreground/30 bg-warning text-warning-foreground"
          >
            <h2 id="company-pending-title">{t('pending.title')}</h2>
            <p>{t('pending.body')}</p>
            <p>{t('pending.meanwhile')}</p>
            <ul className={actionBarClassName}>
              <li>
                <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.profile}>
                  {t('links.profile')}
                </Link>
              </li>
              <li>
                <Link
                  className={buttonVariants({ variant: 'outline' })}
                  href={ctx.paths.legalParties}
                >
                  {t('pending.legalParties')}
                </Link>
              </li>
            </ul>
          </SectionCard>
        ) : null}
        <DescriptionList>
          <dt>{t('verification')}</dt>
          <dd>
            <Badge variant={ctx.org.verified ? 'success' : 'warning'}>
              {ctx.org.verified ? t('verified') : t('notVerified')}
            </Badge>
          </dd>
          {company?.sector_code ? (
            <>
              <dt>{t('sector')}</dt>
              <dd>{company.sector_code}</dd>
            </>
          ) : null}
          {size ? (
            <>
              <dt>{t('size')}</dt>
              <dd>{tSize.has(size as never) ? tSize(size as never) : size}</dd>
            </>
          ) : null}
          {company?.hq_city ? (
            <>
              <dt>{t('hqCity')}</dt>
              <dd>{company.hq_city}</dd>
            </>
          ) : null}
        </DescriptionList>
        {entitlements ? <EntitlementAvailability available={entitlements.available} /> : null}
        {ctx.management ? (
          <ul className={actionBarClassName}>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.offerings}>
                {t('links.offerings')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={p.orders}>
                {t('links.orders')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={p.discovery}>
                {t('links.discovery')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={p.contactRequests}>
                {t('links.contactRequests')}
              </Link>
            </li>
            <li>
              <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.profile}>
                {t('links.profile')}
              </Link>
            </li>
          </ul>
        ) : null}
        {ctx.org.status === 'active' ? (
          <p>
            <Link href={companyPath(ctx.org.slug)}>{t('publicPage')}</Link>
          </p>
        ) : null}
        {stats ? (
          <>
            <StatsRangeForm
              id="company-stats-range"
              path={ctx.paths.home}
              range={stats.data.range}
              today={today}
              invalid={stats.invalid}
            />
            <CompanyStatsView stats={stats.data} ctx={ctx} />
          </>
        ) : null}
      </main>
    );
  });
}
