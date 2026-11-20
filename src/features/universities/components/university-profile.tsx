import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ClubCard } from '@/features/clubs/components/club-card';
import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { ProfileHeader } from '@/features/public/components/profile-header';
import { labelOr } from '@/features/public/labels';
import { UNIVERSITIES_PATH, universityClubsPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { UniversityClubs } from '../data';
import { universityJsonLd } from '../seo';
import { type DepartmentView, groupByFaculty, type UniversityView } from '../view';

/**
 * Üniversite sayfası: bilgiler, fakültelere göre bölümler, üniversitenin kulüpleri ve resmî sayfalardan otomatik
 * toplanan etkinlikler (WEB-092; ayrı bileşen, Koro etkinliği değil). Kişisel veri yok.
 */
export async function UniversityProfile({
  university,
  departments,
  clubs,
  url,
  imported,
}: {
  university: UniversityView;
  departments: DepartmentView[];
  clubs: UniversityClubs;
  url: string;
  imported?: ReactNode;
}) {
  const [t, tPublic, types] = await Promise.all([
    getTranslations('universities'),
    getTranslations('public'),
    getTranslations('university.overview.types'),
  ]);
  const groups = groupByFaculty(university.faculties, departments);
  return (
    <main id="main">
      <JsonLd data={universityJsonLd(university, url)} />
      <p>
        <Link href={UNIVERSITIES_PATH}>{t('allUniversities')}</Link>
      </p>
      <article>
        <ProfileHeader title={university.name} subtitle={university.city} />

        <SectionCard aria-labelledby="university-details">
          <h2 id="university-details">{tPublic('details')}</h2>
          <DescriptionList>
            {university.shortName ? (
              <>
                <dt>{t('shortName')}</dt>
                <dd>{university.shortName}</dd>
              </>
            ) : null}
            <dt>{tPublic('city')}</dt>
            <dd>{university.city}</dd>
            <dt>{t('type')}</dt>
            <dd>{labelOr(types, university.type)}</dd>
            {university.websiteUrl ? (
              <>
                <dt>{tPublic('website')}</dt>
                <dd>
                  <ExternalLink href={university.websiteUrl}>{university.websiteUrl}</ExternalLink>
                </dd>
              </>
            ) : null}
          </DescriptionList>
        </SectionCard>

        <SectionCard aria-labelledby="university-faculties">
          <h2 id="university-faculties">{t('facultiesTitle')}</h2>
          {groups.length === 0 ? <EmptyState title={t('noFaculties')} /> : null}
          {groups.map((group) => (
            <FacultySection
              key={group.facultyId ?? 'other'}
              name={group.name ?? t('otherDepartments')}
              departments={group.departments}
            />
          ))}
        </SectionCard>

        <section aria-labelledby="university-clubs" className="mb-6">
          <h2 id="university-clubs">{t('clubsTitle')}</h2>
          {clubs.items.length === 0 ? (
            <EmptyState title={t('noClubs')} />
          ) : (
            <CardList columns={3}>
              {clubs.items.map((club) => (
                <ClubCard key={club.slug} club={club} />
              ))}
            </CardList>
          )}
          {clubs.hasMore ? (
            <Link
              href={universityClubsPath(university.universityId)}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('allClubs')}
            </Link>
          ) : null}
        </section>

        {imported}
      </article>
    </main>
  );
}

async function FacultySection({
  name,
  departments,
}: {
  name: string;
  departments: DepartmentView[];
}) {
  const [t, degrees] = await Promise.all([
    getTranslations('universities'),
    getTranslations('profile.degreeLevels'),
  ]);
  return (
    <>
      <h3>{name}</h3>
      {departments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('noDepartments')}</p>
      ) : (
        <ul>
          {departments.map((d) => (
            <li key={d.departmentId}>
              {d.name} · {labelOr(degrees, d.degreeLevel)}
              {d.durationYears ? <> · {t('years', { count: d.durationYears })}</> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
