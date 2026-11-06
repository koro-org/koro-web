import type { UniversityView } from './view';

/** schema.org `CollegeOrUniversity`: dizin kaydı. YÖK kodu yok (görünüme girmez). */
export function universityJsonLd(university: UniversityView, url: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: university.name,
    url,
    ...(university.shortName ? { alternateName: university.shortName } : {}),
    ...(university.websiteUrl ? { sameAs: [university.websiteUrl] } : {}),
    address: { '@type': 'PostalAddress', addressLocality: university.city },
    ...(university.faculties.length > 0
      ? {
          department: university.faculties.map((f) => ({
            '@type': 'EducationalOrganization',
            name: f.name,
          })),
        }
      : {}),
  };
}
