import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { loadImportedEventsSection } from '@/features/imported-events/data';
import { universityPath } from '@/features/public/paths';
import { requestNow } from '@/features/public/request-time';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { campusCards, campusSections } from '@/features/universities/campus';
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

/** Kampüs şeridine aday toplanan etkinlik sayısı (WEB-092 `listImportedEvents?university_id`). */
const CAMPUS_IMPORTED_LIMIT = 24;

/**
 * Public üniversite sayfası = kampüsün keşif sayfası (WEB-070 → WEB-100). Üniversitenin slug'ı yok, adres katalog
 * kimliğiyle (`university_id`); biçim dışı kimlik API'ye gitmeden 404. Etkin olmayan üniversite Go'da 404'tür.
 * Etkinlikler `listEvents?university_id` (kulüpleri dahil) ve kampüsten toplanan etkinlikler
 * (`listImportedEvents?university_id`) aynı şeritte aynı kartla (07 Ç-4).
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
  const [departments, clubs] = await Promise.all([
    loadUniversityDepartments(university.universityId),
    loadUniversityClubs(university.universityId),
  ]);
  return (
    <UniversityProfile
      university={university}
      departments={departments}
      clubs={clubs}
      events={async () => {
        const [campus, imported] = await Promise.all([
          loadCampusEvents(university.universityId),
          loadImportedEventsSection(
            { university_id: university.universityId },
            CAMPUS_IMPORTED_LIMIT,
          ),
        ]);
        return {
          cards: campusCards(campus.items, imported),
          categories: campusSections(campus.items, now, imported).categories.map(
            ({ category }) => category,
          ),
        };
      }}
      url={absoluteUrl(universityPath(university.universityId), locale, siteUrl())}
      now={now}
    />
  );
}
