import { eventKey } from '@/features/events/key';

/**
 * Public sayfa yolları (dil öneksiz; `Link`/`getPathname` dili ekler). Bağlantı, kanonik adres ve sitemap aynı
 * kaynaktan üretilir. Yol adları Türkçe (AGENTS.md).
 */
export const CLUBS_PATH = '/kulupler';
export const COMPANIES_PATH = '/sirketler';
export const EVENTS_PATH = '/etkinlikler';

export const clubPath = (slug: string) => `${CLUBS_PATH}/${slug}`;
export const companyPath = (slug: string) => `${COMPANIES_PATH}/${slug}`;
export const eventPath = (eventId: string, slug: string) =>
  `${EVENTS_PATH}/${eventKey(eventId, slug)}`;

/** Org'un public sayfası; sayfası olmayan tür (üniversite, platform, STK) için `undefined`. */
export function orgPath(kind: string, slug: string): string | undefined {
  if (!slug) return undefined;
  if (kind === 'club') return clubPath(slug);
  if (kind === 'company') return companyPath(slug);
  return undefined;
}

/** Go org slug kuralı (02: `^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 80). Biçim dışı slug için API'ye gidilmez. */
const ORG_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function isOrgSlug(value: string): boolean {
  return value.length <= 80 && ORG_SLUG.test(value);
}

/** Liste sayfalarında sonraki sayfa imleci (`?sonraki=`; Go'nun opak `next_cursor`'ı, ≤ 512). */
export const CURSOR_PARAM = 'sonraki';
export function readCursor(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.length <= 512 ? v : undefined;
}
