import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { universityPath } from '@/features/public/paths';
import { requestNow } from '@/features/public/request-time';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { campusSections } from '@/features/universities/campus';
import { UniversityProfile } from '@/features/universities/components/university-profile';
import {
  loadCampusEvents,
  loadUniversity,
  loadUniversityClubs,
  loadUniversityDepartments,
} from '@/features/universities/data';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; universite: string }> };

/**
 * Public üniversite sayfası = kampüsün keşif sayfası (WEB-070 → WEB-100). Üniversitenin slug'ı yok, adres katalog
 * kimliğiyle (`university_id`); biçim dışı kimlik API'ye gitmeden 404. Etkin olmayan üniversite Go'da 404'tür.
 * Etkinlikler `listEvents?university_id` (kulüpleri dahil); toplanan etkinlikler WEB-092 tabanına geçince aynı
 * şeride eklenir.
 */
async function resolveUniversity(params: Props['params']) {
  const locale = await initLocale(params);
  const { universite } = await params;
  if (!isUuid(universite)) notFound();
  const university = await loadUniversity(universite);
  if (!university) notFound();
  return { locale, university };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, university } = await resolveUniversity(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: universityPath(university.universityId),
    locale,
    title: university.name,
    description: t('universities.metaDescription', {
      name: university.name,
      city: university.city,
    }),
    siteName: t('common.appName'),
  });
}

export default async function Page({ params }: Props) {
  const { locale, university } = await resolveUniversity(params);
  const now = await requestNow();
  const [departments, clubs, campus] = await Promise.all([
    loadUniversityDepartments(university.universityId),
    loadUniversityClubs(university.universityId),
    loadCampusEvents(university.universityId),
  ]);
  const sections = campusSections(campus.items, now);
  return (
    <UniversityProfile
      university={university}
      departments={departments}
      clubs={clubs}
      events={sections.events}
      thisWeek={sections.thisWeek}
      categories={
        campus.complete
          ? sections.categories
          : sections.categories.map(({ category }) => ({ category }))
      }
      {...(campus.complete ? { upcomingCount: campus.items.length } : {})}
      url={absoluteUrl(universityPath(university.universityId), locale, siteUrl())}
      now={now}
    />
  );
}
