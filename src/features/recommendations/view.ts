import { type ClubCardView, toClubCardView } from '@/features/clubs/view';
import { type EventCardView, toSignedInEventCardView } from '@/features/events/view';
import type {
  RecommendationsDTO,
  RecommendedClubDTOReasonsItem,
  RecommendedEventDTO,
  RecommendedEventDTOReasonsItem,
} from '@/lib/api/generated/model';

/**
 * Öğrenci önerileri (BE-174 `listMyRecommendations`) görünüm modeli. Go yalnız kural kodu verir (puan/sayı yok);
 * metin istemcide (`recommendations.reasons.<anahtar>`). Rozet `reasons[0]`'dır; `starting_soon` hiçbir zaman tek
 * gelmez ve yalnız ek rozettir ("Yakında"). `followed_org` düzenleyen kulüpse "takip ettiğin kulüp", değilse
 * "takip ettiğin kurum".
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
  | 'popularInUniversity';

const EVENT_REASONS: Record<
  Exclude<RecommendedEventDTOReasonsItem, 'followed_org'>,
  RecommendationReasonKey
> = {
  attended_category: 'attendedCategory',
  same_university: 'sameUniversity',
  popular: 'popular',
  starting_soon: 'startingSoon',
};

const CLUB_REASONS: Record<RecommendedClubDTOReasonsItem, RecommendationReasonKey> = {
  attended_organiser: 'attendedOrganiser',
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

export type RecommendationsView =
  | {
      enabled: true;
      events: RecommendedEventView[];
      clubs: RecommendedClubView[];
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

export function toRecommendationsView(
  dto: RecommendationsDTO,
  mediaOrigin?: string,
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
  return { enabled: true, events, clubs };
}
