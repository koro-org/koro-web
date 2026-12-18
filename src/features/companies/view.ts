import type { OrgCardDTO } from '@/lib/api/generated/model';

import type { OrgView } from '@/features/orgs/view';
import { publicMediaUrl } from '@/features/public/media';

/** Go `size_band` değerleri (createCompany enum'u); çeviri anahtarı `companies.sizeBands.<değer>`. */
export const SIZE_BANDS = ['1-10', '11-50', '51-200', '201-1000', '1000+'] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];

export function asSizeBand(value: string | undefined): SizeBand | undefined {
  return SIZE_BANDS.find((b) => b === value);
}

/** schema.org `numberOfEmployees` aralığı (`1000+` → yalnız alt sınır). */
export function employeeRange(band: SizeBand): { minValue: number; maxValue?: number } {
  const [min, max] = band.replace('+', '').split('-').map(Number);
  return max ? { minValue: min!, maxValue: max } : { minValue: min! };
}

export type CompanyCardView = {
  /** Okurun takip durumu için (`listMyOrgRelations`). */
  orgId: string;
  name: string;
  slug: string;
  city?: string;
  /** Sektör kodu (`listCompanySectors`; eski serbest kod olabilir, adı `sectorName` verir). */
  sectorCode?: string;
  verified: boolean;
  /** Kalıcı public logo (BE-120), public medya origin'indeyse; yoksa amblem baş harflerle. */
  logoUrl?: string;
};

/** `listCompanies` kartı; başka tür gelirse (savunma) `null`. */
export function toCompanyCardView(dto: OrgCardDTO, mediaOrigin?: string): CompanyCardView | null {
  if (dto.kind !== 'company') return null;
  const logoUrl = publicMediaUrl(dto.logo_public_url, mediaOrigin);
  return {
    orgId: dto.org_id,
    name: dto.name,
    slug: dto.slug,
    city: dto.city || undefined,
    verified: dto.verified,
    ...(dto.sector_code ? { sectorCode: dto.sector_code } : {}),
    ...(logoUrl ? { logoUrl } : {}),
  };
}

/** schema.org `Organization` (şirket). */
export function companyJsonLd(org: OrgView, url: string): object {
  const band = asSizeBand(org.company?.sizeBand);
  const city = org.company?.hqCity ?? org.city;
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: org.name,
    url,
    description: org.description,
    ...(org.logoUrl ? { logo: org.logoUrl } : {}),
    ...(org.websiteUrl ? { sameAs: [org.websiteUrl] } : {}),
    ...(city ? { address: { '@type': 'PostalAddress', addressLocality: city } } : {}),
    ...(band
      ? { numberOfEmployees: { '@type': 'QuantitativeValue', ...employeeRange(band) } }
      : {}),
  };
}
