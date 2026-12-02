import type { KulupKartiVerisi } from '@/components/koro/kulup-karti';
import type { ClubCardDTO, ClubDTO } from '@/lib/api/generated/model';

import { type OrgView, toOrgView } from '@/features/orgs/view';
import { publicMediaUrl } from '@/features/public/media';
import { clubPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';

/** Kulüp sayfasının görünümü (izin listesi; kişisel veri yok, üye listesi hiç yok). */
export type ClubView = {
  clubId: string;
  org: OrgView;
  university: { universityId: string; name: string; shortName?: string; city: string };
  category: string;
  joinPolicy: ClubDTO['join_policy'];
  claimed: boolean;
  /** Hassas kulüp: üyelik hiç gösterilmez (sayı da). */
  membershipPrivate: boolean;
  /** Go k-anonimlik: 10'un altında ya da hassas kulüpte `null`. */
  memberCount: number | null;
  socialLinks: { network: string; url: string }[];
  foundedYear?: number;
};

export function toClubView(dto: ClubDTO, mediaOrigin?: string): ClubView {
  return {
    clubId: dto.club_id,
    org: toOrgView(dto.org, mediaOrigin),
    university: {
      universityId: dto.university.university_id,
      name: dto.university.name,
      shortName: dto.university.short_name || undefined,
      city: dto.university.city,
    },
    category: dto.category,
    joinPolicy: dto.join_policy,
    claimed: dto.claim_status === 'claimed',
    membershipPrivate: dto.membership_private,
    memberCount: dto.membership_private ? null : (dto.member_count ?? null),
    socialLinks: Object.entries(dto.social_links ?? {})
      .map(([network, url]) => ({ network, url: safeExternalUrl(url) }))
      .filter((l): l is { network: string; url: string } => Boolean(l.url))
      .sort((a, b) => a.network.localeCompare(b.network)),
    ...(dto.founded_year ? { foundedYear: dto.founded_year } : {}),
  };
}

export type ClubCardView = {
  /** Kulübün org kimliği (okurun takip durumu için; `listMyOrgRelations`). */
  orgId: string;
  name: string;
  slug: string;
  category: string;
  memberCount: number | null;
  /** Kalıcı public logo (BE-126; hassas kulüpte Go vermez), public medya origin'indeyse. */
  logoUrl?: string;
  /** Sahiplenilmiş kulüp (kartta doğrulama tiki, 07 §6.3). */
  claimed: boolean;
  universityId: string;
};

export function toClubCardView(dto: ClubCardDTO, mediaOrigin?: string): ClubCardView {
  const logoUrl = publicMediaUrl(dto.logo_public_url, mediaOrigin);
  return {
    orgId: dto.club_id,
    name: dto.name,
    slug: dto.slug,
    category: dto.category,
    memberCount: dto.membership_private ? null : (dto.member_count ?? null),
    ...(logoUrl ? { logoUrl } : {}),
    claimed: dto.claim_status === 'claimed',
    universityId: dto.university_id,
  };
}

/**
 * Kulüp kartının görünüm modeli (`KulupKarti`, WEB-097/100). Kategori etiketi ve üniversite adı çağırandan (çeviri ve
 * katalog sayfada okunur); kapak yok (Go kart DTO'sunda kapak alanı yok) → kırpma kapak.
 */
export function toKulupKarti(
  club: ClubCardView,
  labels: { category: string; university?: string },
): KulupKartiVerisi {
  return {
    id: club.orgId,
    href: clubPath(club.slug),
    name: club.name,
    category: labels.category,
    ...(labels.university ? { university: labels.university } : {}),
    ...(club.logoUrl ? { logoUrl: club.logoUrl } : {}),
    verified: club.claimed,
  };
}

/** Kulüp sayfasının sekme parametresi (`?sekme=hakkinda`; Türkçe, kişisel olmayan değer). Duyurular kendi rotasında. */
export const CLUB_TAB_PARAM = 'sekme';
export const CLUB_ABOUT_TAB = 'hakkinda';
export type ClubTab = 'events' | 'about' | 'posts';

/** Adresteki sekme: yalnız `hakkinda` tanınır, başka değer Etkinlikler'dir (varsayılan sekme). */
export function readClubTab(value: string | string[] | undefined): 'events' | 'about' {
  return (Array.isArray(value) ? value[0] : value) === CLUB_ABOUT_TAB ? 'about' : 'events';
}

/** Başlıktaki sosyal simgeler: kulübün bağlantıları + (ayrı ağ olarak yoksa) org web sitesi. */
export function clubSocialLinks(club: ClubView): { network: string; url: string }[] {
  const links = [...club.socialLinks];
  const site = club.org.websiteUrl;
  if (site && !links.some((l) => l.network === 'website' || l.url === site)) {
    links.push({ network: 'website', url: site });
  }
  return links;
}
