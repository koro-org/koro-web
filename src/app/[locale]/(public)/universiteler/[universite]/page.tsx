import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ImportedEventsSection } from '@/features/imported-events/components/imported-event-list';
import { loadImportedEventsSection } from '@/features/imported-events/data';
import { universityPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { UniversityProfile } from '@/features/universities/components/university-profile';
import {
  loadUniversity,
  loadUniversityClubs,
  loadUniversityDepartments,
} from '@/features/universities/data';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; universite: string }> };

/**
 * Public üniversite sayfası (WEB-070). Üniversitenin slug'ı yok, adres katalog kimliğiyle (`university_id`); biçim dışı
 * kimlik API'ye gitmeden 404. Etkin olmayan üniversite Go'da 404'tür.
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
  const [departments, clubs, imported] = await Promise.all([
    loadUniversityDepartments(university.universityId),
    loadUniversityClubs(university.universityId),
    loadImportedEventsSection({ university_id: university.universityId }),
  ]);
  return (
    <UniversityProfile
      university={university}
      departments={departments}
      clubs={clubs}
      imported={<ImportedEventsSection events={imported} />}
      url={absoluteUrl(universityPath(university.universityId), locale, siteUrl())}
    />
  );
}
