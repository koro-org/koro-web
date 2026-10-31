import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { loadClub } from '@/features/club/server/club';
import { clubPath } from '@/features/public/paths';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';

export const generateMetadata = orgTitle('overview');

/** Kulüp paneli genel bakış: katalog özeti ve sık işler (bağlantılar yalnız kolaylık; yetki Go'da). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, tClubs, club] = await Promise.all([
      getTranslations('club.overview'),
      getTranslations('clubs'),
      loadClub(ctx.orgId),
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
      </main>
    );
  });
}
