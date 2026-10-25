import type { ClubView } from './view';

/** schema.org `Organization` (kulüp) + bağlı üniversite. Üye sayısı ve kişi bilgisi yok. */
export function clubJsonLd(club: ClubView, url: string): object {
  const sameAs = [club.org.websiteUrl, ...club.socialLinks.map((l) => l.url)].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: club.org.name,
    url,
    description: club.org.description,
    ...(club.org.logoUrl ? { logo: club.org.logoUrl } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(club.foundedYear ? { foundingDate: String(club.foundedYear) } : {}),
    parentOrganization: { '@type': 'CollegeOrUniversity', name: club.university.name },
    address: { '@type': 'PostalAddress', addressLocality: club.org.city ?? club.university.city },
  };
}
