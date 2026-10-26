import type { ClubCardDTO, ClubDTO } from '@/lib/api/generated/model';

import { type OrgView, toOrgView } from '@/features/orgs/view';
import { publicMediaUrl } from '@/features/public/media';
import { safeExternalUrl } from '@/features/public/text';

/** Kulüp sayfasının görünümü (izin listesi; kişisel veri yok, üye listesi hiç yok). */
export type ClubView = {
  clubId: string;
  org: OrgView;
  university: { name: string; shortName?: string; city: string };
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
  };
}
