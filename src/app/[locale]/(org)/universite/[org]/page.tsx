import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { STATUS_PARAM } from '@/features/org/list';
import { loadUniversityRecord } from '@/features/university/server/university';
import { Link } from '@/i18n/navigation';
import { universityPanelPaths } from '@/lib/routes';

export const generateMetadata = orgTitle('overview');

/**
 * Üniversite paneli genel bakış (WEB-014): katalog kaydı (public `listUniversities`) ve sık işler. Bağlantılar yalnız
 * kolaylık: temsilci (`university_rep`) teklif onayı, sahiplik talepleri, üyeler ve denetim kaydını görür; kariyer
 * merkezine (`career_staff`) bunlar kapalıdır (03 k-cs). Davetleri yalnız platform yöneticisi yönetir (03 k5).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const [t, record] = await Promise.all([
      getTranslations('university.overview'),
      loadUniversityRecord(ctx.orgId),
    ]);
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
      </main>
    );
  });
}
