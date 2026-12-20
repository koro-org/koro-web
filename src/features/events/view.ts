import type { EventCardDTO, EventDTO, EventOrgDTO } from '@/lib/api/generated/model';

import { publicMediaUrl } from '@/features/public/media';

import { type RichBlock, toRichBlocks } from './rich-text';

/**
 * Etkinlik sayfasının görünümü: "use cache"e giren tek biçim. **İzin listesi**: kişisel ya da yöneticiye özel
 * alanlar (`my_registration`, `online_url`, `cover_file_id`, `is_sensitive_category`) hiç kopyalanmaz;
 * `confirmed_count` public bir sayıdır (Go anonim okumaya da verir), detayda "N kişi katılıyor" / "Son N yer" için
 * alınır (WEB-099, Q-89: katılımcı avatarı yok, yalnız sayı); `cover_url` ≤ 5 dk imzalı adres olduğu için alınmaz, yalnız kalıcı `cover_public_url` (BE-120; public
 * medya origin'indeyse; `mediaOrigin` = `KORO_PUBLIC_MEDIA_ORIGIN`, yükleyici verir). Anonim istekte Go zaten yalnız public
 * etkinliği döndürür; public olmayan ya da taslak gelirse (savunma) görünüm `null` olur.
 */
export type EventOrganizer = {
  kind: EventOrgDTO['kind'];
  /** Org kimliği (düzenleyen kulübün kartı ve takip düğmesi). */
  orgId: string;
  name: string;
  slug: string;
};

export type EventView = {
  eventId: string;
  slug: string;
  title: string;
  summary?: string;
  description: RichBlock[];
  category: string;
  format: EventDTO['format'];
  status: 'published' | 'cancelled' | 'completed';
  startsAt: string;
  endsAt: string;
  timeZone: string;
  locationName?: string;
  address?: string;
  city?: string;
  capacity?: number;
  /** Onaylı kayıt sayısı (önbellekli okuma; birkaç dakika eski olabilir). */
  confirmedCount: number;
  waitlistEnabled: boolean;
  requiresRegistration: boolean;
  registrationMode: EventDTO['registration_mode'];
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  /** Onaylı kaydın son iptal anı (varsa; başlangıçtan önce de iptal kapanır). */
  cancelDeadlineAt?: string;
  cancelReason?: string;
  /** Kalıcı public kapak adresi (OG görseli de); yoksa kapak gösterilmez. */
  coverUrl?: string;
  organizer: EventOrganizer;
};

type PublicStatus = EventView['status'];
const PUBLIC_STATUSES: readonly string[] = ['published', 'cancelled', 'completed'];
const isPublicStatus = (s: string): s is PublicStatus => PUBLIC_STATUSES.includes(s);

const organizerOf = (org: EventOrgDTO): EventOrganizer => ({
  kind: org.kind,
  orgId: org.org_id,
  name: org.name,
  slug: org.slug,
});

/** Önbelleğe giren görünüm: yalnız `public` etkinlik. */
export function toEventView(dto: EventDTO, mediaOrigin?: string): EventView | null {
  return dto.visibility === 'public' ? toSignedInEventView(dto, mediaOrigin) : null;
}

/**
 * Oturumlu okurun gördüğü etkinlik (`university`/`members` dahil; WEB-005). Aynı izin listesi; **önbelleğe girmez**
 * (yalnız `serverFetch` yanıtından, istek başına). Taslak yine `null`.
 */
export function toSignedInEventView(dto: EventDTO, mediaOrigin?: string): EventView | null {
  if (!isPublicStatus(dto.status)) return null;
  const coverUrl = publicMediaUrl(dto.cover_public_url, mediaOrigin);
  return {
    eventId: dto.event_id,
    slug: dto.slug,
    title: dto.title,
    summary: dto.summary || undefined,
    description: toRichBlocks(dto.description_json),
    category: dto.category,
    format: dto.format,
    status: dto.status,
    startsAt: dto.starts_at,
    endsAt: dto.ends_at,
    timeZone: dto.display_timezone,
    locationName: dto.location_name || undefined,
    address: dto.address || undefined,
    city: dto.city || undefined,
    ...(dto.capacity ? { capacity: dto.capacity } : {}),
    confirmedCount: dto.confirmed_count,
    waitlistEnabled: dto.waitlist_enabled,
    requiresRegistration: dto.requires_registration,
    registrationMode: dto.registration_mode,
    registrationOpensAt: dto.registration_opens_at || undefined,
    registrationClosesAt: dto.registration_closes_at || undefined,
    cancelDeadlineAt: dto.cancel_deadline_at || undefined,
    cancelReason: dto.status === 'cancelled' ? dto.cancel_reason || undefined : undefined,
    ...(coverUrl ? { coverUrl } : {}),
    organizer: organizerOf(dto.org),
  };
}

export type EventCardView = Pick<
  EventView,
  | 'eventId'
  | 'slug'
  | 'title'
  | 'summary'
  | 'category'
  | 'format'
  | 'status'
  | 'startsAt'
  | 'endsAt'
  | 'timeZone'
  | 'city'
  | 'locationName'
  | 'organizer'
  | 'coverUrl'
>;

export function toEventCardView(dto: EventCardDTO, mediaOrigin?: string): EventCardView | null {
  return dto.visibility === 'public' ? toSignedInEventCardView(dto, mediaOrigin) : null;
}

/**
 * Oturumlu listelerin kartı (ör. kulüplerimin etkinlikleri); önbelleğe girmez. Kapak yalnız kalıcı `cover_public_url`
 * (`mediaOrigin` verilmezse kapak yok; WEB-098 etkinlik kartı).
 */
export function toSignedInEventCardView(
  dto: EventCardDTO,
  mediaOrigin?: string,
): EventCardView | null {
  if (!isPublicStatus(dto.status)) return null;
  const coverUrl = publicMediaUrl(dto.cover_public_url, mediaOrigin);
  return {
    eventId: dto.event_id,
    slug: dto.slug,
    title: dto.title,
    summary: dto.summary || undefined,
    category: dto.category,
    format: dto.format,
    status: dto.status,
    startsAt: dto.starts_at,
    endsAt: dto.ends_at,
    timeZone: dto.display_timezone,
    city: dto.city || undefined,
    locationName: dto.location_name || undefined,
    ...(coverUrl ? { coverUrl } : {}),
    organizer: organizerOf(dto.org),
  };
}

const cards =
  (map: (dto: EventCardDTO, mediaOrigin?: string) => EventCardView | null) =>
  (items: EventCardDTO[], mediaOrigin?: string): EventCardView[] =>
    items.map((dto) => map(dto, mediaOrigin)).filter((e): e is EventCardView => e !== null);

export const toEventCards = cards(toEventCardView);
export const toSignedInEventCards = cards(toSignedInEventCardView);
