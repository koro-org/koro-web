import type { OrgPublicDTO } from '@/lib/api/generated/model';

import { publicMediaUrl } from '@/features/public/media';
import { safeExternalUrl } from '@/features/public/text';

/**
 * Org'un public görünümü: sayfanın ve "use cache"in taşıdığı tek biçim. Yalnız sayfada gösterilen, kişisel
 * olmayan alanlar seçilir (izin listesi); `logo_url` (≤ 5 dk imzalı adres) bilerek alınmaz, yalnız kalıcı
 * `logo_public_url` (BE-120; public medya origin'indeyse, `publicMediaUrl`).
 */
export type OrgView = {
  orgId: string;
  kind: OrgPublicDTO['kind'];
  name: string;
  slug: string;
  description?: string;
  city?: string;
  websiteUrl?: string;
  /** Kalıcı public logo adresi (OG görseli de); yoksa logo gösterilmez. */
  logoUrl?: string;
  verified: boolean;
  /** Go k-anonimlik: 10'un altında `null`. */
  followerCount: number | null;
  /** Askıdaki org: sayfa açılır, dizine girmez. */
  suspended: boolean;
  company?: { hqCity?: string; sizeBand?: string; sectorCode?: string };
};

/** `mediaOrigin`: `KORO_PUBLIC_MEDIA_ORIGIN` (yükleyici verir; yoksa görsel yok). */
export function toOrgView(dto: OrgPublicDTO, mediaOrigin?: string): OrgView {
  const logoUrl = publicMediaUrl(dto.logo_public_url, mediaOrigin);
  const company = dto.kind === 'company' && dto.company ? dto.company : undefined;
  return {
    orgId: dto.org_id,
    kind: dto.kind,
    name: dto.name,
    slug: dto.slug,
    description: dto.description || undefined,
    city: dto.city || undefined,
    websiteUrl: safeExternalUrl(dto.website_url),
    ...(logoUrl ? { logoUrl } : {}),
    verified: dto.verified,
    followerCount: dto.follower_count ?? null,
    suspended: dto.status === 'suspended',
    ...(company
      ? {
          company: {
            hqCity: company.hq_city || undefined,
            sizeBand: company.size_band || undefined,
            ...(company.sector_code ? { sectorCode: company.sector_code } : {}),
          },
        }
      : {}),
  };
}

/** Go yalnız `active` ve `suspended` org'u herkese döndürür; başka durum gelirse (savunma) sayfa yok sayılır. */
export function isPublicOrg(dto: OrgPublicDTO): boolean {
  return dto.status === 'active' || dto.status === 'suspended';
}
