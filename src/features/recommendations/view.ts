import { type ClubCardView, toClubCardView } from '@/features/clubs/view';
import { type EventCardView, toSignedInEventCardView } from '@/features/events/view';
import type {
  PostDTO,
  RecommendationsDTO,
  RecommendedClubDTOReasonsItem,
  RecommendedEventDTO,
  RecommendedEventDTOReasonsItem,
  RecommendedOpportunityDTO,
  RecommendedOpportunityDTOReasonsItem,
} from '@/lib/api/generated/model';

/**
 * Öğrenci önerileri (BE-174 `listMyRecommendations`) görünüm modeli. Go yalnız kural kodu verir (puan/sayı yok);
 * metin istemcide (`recommendations.reasons.<anahtar>`). Rozet `reasons[0]`'dır; `starting_soon` hiçbir zaman tek
 * gelmez ve yalnız ek rozettir ("Yakında"). `followed_org` düzenleyen kulüpse "takip ettiğin kulüp", değilse
 * "takip ettiğin kurum".
 *
 * Fırsat çağrıları (BE-191, WEB-084): `post` akıştaki gönderinin aynısı (mevcut gönderi kartı); `deadline_soon` yalnız ek
 * rozettir ("Son başvuru yakında"), `attended_organiser` yazar kulüp değilse "etkinliğine katıldığın kurum".
 *
 * İlgi alanları (BE-204, WEB-089): üç türde de `matches_interest` → "İlgi alanına uygun". Profilde ilgi alanı yoksa
 * (`interests: []`) bölüm profil düzenlemeye bağlantı verir (`suggestInterests`); profil okunamadıysa bağlantı yok.
 */
export type RecommendationReasonKey =
  | 'followedClub'
  | 'followedOrg'
  | 'attendedCategory'
  | 'sameUniversity'
  | 'popular'
  | 'startingSoon'
  | 'attendedOrganiser'
  | 'popularInDepartment'
  | 'popularInUniversity'
  | 'attendedOrganiserOrg'
  | 'eligibleYear'
  | 'deadlineSoon'
  | 'matchesInterest';

const EVENT_REASONS: Record<
  Exclude<RecommendedEventDTOReasonsItem, 'followed_org'>,
  RecommendationReasonKey
> = {
  matches_interest: 'matchesInterest',
  attended_category: 'attendedCategory',
  same_university: 'sameUniversity',
  popular: 'popular',
  starting_soon: 'startingSoon',
};

const CLUB_REASONS: Record<RecommendedClubDTOReasonsItem, RecommendationReasonKey> = {
  attended_organiser: 'attendedOrganiser',
  matches_interest: 'matchesInterest',
  popular_in_department: 'popularInDepartment',
  popular_in_university: 'popularInUniversity',
};

export type RecommendedEventView = {
  event: EventCardView;
  reason: RecommendationReasonKey;
  /** `starting_soon` ek rozeti (asıl rozet başka bir kuraldır). */
  startingSoon: boolean;
};

export type RecommendedClubView = { club: ClubCardView; reason: RecommendationReasonKey };

export type RecommendedOpportunityView = {
  post: PostDTO;
  reason: RecommendationReasonKey;
  /** `deadline_soon` ek rozeti (asıl rozet başka bir kuraldır). */
  deadlineSoon: boolean;
};

export type RecommendationsView =
  | {
      enabled: true;
      events: RecommendedEventView[];
      clubs: RecommendedClubView[];
      opportunities: RecommendedOpportunityView[];
      /** Profilde ilgi alanı yok: "İlgi alanlarını seç" bağlantısı. */
      suggestInterests: boolean;
    }
  | {
      enabled: false;
      /** Tercih `default` (reşit olmayanda ürün varsayılanı kapalı): "açmak ister misin?"; değilse "kapattın". */
      offerToEnable: boolean;
    };

/** Etkinliğin asıl rozeti: ilk kural (`starting_soon` yalnız ek rozet; tek başına gelirse yine de gösterilir). */
export function eventReason(item: Pick<RecommendedEventDTO, 'event' | 'reasons'>): {
  reason: RecommendationReasonKey;
  startingSoon: boolean;
} {
  const primary = item.reasons.find((r) => r !== 'starting_soon') ?? item.reasons[0]!;
  const reason =
    primary === 'followed_org'
      ? item.event.org.kind === 'club'
        ? 'followedClub'
        : 'followedOrg'
      : EVENT_REASONS[primary];
  return {
    reason,
    startingSoon: primary !== 'starting_soon' && item.reasons.includes('starting_soon'),
  };
}

const OPPORTUNITY_REASONS: Record<
  Exclude<RecommendedOpportunityDTOReasonsItem, 'followed_org' | 'attended_organiser'>,
  RecommendationReasonKey
> = {
  matches_interest: 'matchesInterest',
  same_university: 'sameUniversity',
  eligible_year: 'eligibleYear',
  popular: 'popular',
  deadline_soon: 'deadlineSoon',
};

/** Fırsatın asıl rozeti: ilk kural (`deadline_soon` yalnız ek rozet; tek başına gelirse yine de gösterilir). */
export function opportunityReason(item: Pick<RecommendedOpportunityDTO, 'post' | 'reasons'>): {
  reason: RecommendationReasonKey;
  deadlineSoon: boolean;
} {
  const primary = item.reasons.find((r) => r !== 'deadline_soon') ?? item.reasons[0]!;
  const club = item.post.author.kind === 'club';
  const reason =
    primary === 'followed_org'
      ? club
        ? 'followedClub'
        : 'followedOrg'
      : primary === 'attended_organiser'
        ? club
          ? 'attendedOrganiser'
          : 'attendedOrganiserOrg'
        : OPPORTUNITY_REASONS[primary];
  return {
    reason,
    deadlineSoon: primary !== 'deadline_soon' && item.reasons.includes('deadline_soon'),
  };
}

export function toRecommendationsView(
  dto: RecommendationsDTO,
  mediaOrigin?: string,
  /** Profilin ilgi alanları; `null` = okunamadı (bağlantı gösterilmez). */
  interests: readonly string[] | null = null,
): RecommendationsView {
  if (!dto.enabled) return { enabled: false, offerToEnable: dto.choice === 'default' };
  const events: RecommendedEventView[] = [];
  for (const item of dto.events) {
    // Oturumlu kart (üyelere özel olanlar dahil; önbelleğe girmez); yayımlanmamış durum Go'dan gelmez, gelirse düşer.
    const event = toSignedInEventCardView(item.event);
    if (event) events.push({ event, ...eventReason(item) });
  }
  const clubs = dto.clubs.map((item) => ({
    club: toClubCardView(item.club, mediaOrigin),
    reason: CLUB_REASONS[item.reasons[0]!],
  }));
  // Yalnız fırsat çağrısı gelir (Go); başka tür gelirse öneri olarak gösterilmez.
  const opportunities = dto.opportunities
    .filter((item) => item.post.kind === 'opportunity_call')
    .map((item) => ({ post: item.post, ...opportunityReason(item) }));
  return {
    enabled: true,
    events,
    clubs,
    opportunities,
    suggestInterests: interests !== null && interests.length === 0,
  };
}
