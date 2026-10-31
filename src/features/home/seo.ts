/** Ana sayfanın yolu (dil öneksiz). */
export const HOME_PATH = '/';

/**
 * Ana sayfanın yapılandırılmış verisi (schema.org): platformun kendisi (`Organization`) ve site (`WebSite`). Saf;
 * adresler çağırandan. Arama kutusu (`SearchAction`) yok: sitede genel arama sayfası yok.
 */
export function homeJsonLd({
  siteUrl,
  pageUrl,
  name,
  description,
  locale,
}: {
  /** Sitenin kök adresi (`KORO_PUBLIC_SITE_URL`). */
  siteUrl: string;
  /** Ana sayfanın o dildeki mutlak adresi. */
  pageUrl: string;
  name: string;
  description: string;
  locale: string;
}): object {
  const root = new URL('/', siteUrl).toString();
  const orgId = `${root}#organization`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': orgId, name, url: root },
      {
        '@type': 'WebSite',
        '@id': `${root}#website`,
        name,
        url: pageUrl,
        description,
        inLanguage: locale,
        publisher: { '@id': orgId },
      },
    ],
  };
}
