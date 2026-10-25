import { isUuid, UUID_LENGTH } from '@/lib/ids';

/**
 * Etkinlik URL anahtarı: `/etkinlikler/<event_id>-<slug>` (WEB-003 kararı). Go'da etkinlik slug'ı yalnız
 * düzenleyen org içinde tekildir (`events_org_slug_uq`) ve slug ile okuma ucu yoktur; kimlik (UUID) küresel
 * ve kalıcıdır. Slug yalnız okunabilirlik/SEO içindir: değişirse eski adres kalıcı yönlendirmeyle yenisine gider.
 */
/** Go `events_slug_chk`: küçük harf/rakam, tek tire ile ayrılmış, en çok 100. */
const EVENT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_EVENT_SLUG = 100;

export type EventKey = { eventId: string; slug?: string };

/** Etkinliğin kanonik URL parçası. */
export function eventKey(eventId: string, slug: string): string {
  return slug ? `${eventId}-${slug}` : eventId;
}

/** URL parçasını çözer; biçim dışıysa `null` (API'ye hiç gidilmez). Büyük harfli UUID kabul edilip küçültülür. */
export function parseEventKey(value: string): EventKey | null {
  const eventId = value.slice(0, UUID_LENGTH).toLowerCase();
  if (!isUuid(eventId)) return null;
  const rest = value.slice(UUID_LENGTH);
  if (rest === '') return { eventId };
  if (!rest.startsWith('-')) return null;
  const slug = rest.slice(1);
  if (slug.length > MAX_EVENT_SLUG || !EVENT_SLUG.test(slug)) return null;
  return { eventId, slug };
}
