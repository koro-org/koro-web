import { eventKey } from '@/features/events/key';

import { UNIVERSITY_PARAM } from './list-filters';

/**
 * Public sayfa yolları (dil öneksiz; `Link`/`getPathname` dili ekler). Bağlantı, kanonik adres ve sitemap aynı
 * kaynaktan üretilir. Yol adları Türkçe (AGENTS.md).
 */
export const CLUBS_PATH = '/kulupler';
export const COMPANIES_PATH = '/sirketler';
export const EVENTS_PATH = '/etkinlikler';
export const UNIVERSITIES_PATH = '/universiteler';
/** Gönderi (duyuru) sayfası (WEB-035): bildirim ve e-postadaki `/posts/{post_id}` bağlantısının hedefi. */
export const POSTS_PATH = '/gonderiler';

export const clubPath = (slug: string) => `${CLUBS_PATH}/${slug}`;
export const companyPath = (slug: string) => `${COMPANIES_PATH}/${slug}`;
/** Üniversite sayfası; kimlik Go'nun katalog UUID'si (`university_id`; üniversitenin slug'ı yok). */
export const universityPath = (universityId: string) => `${UNIVERSITIES_PATH}/${universityId}`;
/** Kulüp listesi, üniversiteye süzülmüş (WEB-069 süzgeç parametresi; kişisel veri değil). */
export const universityClubsPath = (universityId: string) =>
  `${CLUBS_PATH}?${UNIVERSITY_PARAM}=${encodeURIComponent(universityId)}`;
export const eventPath = (eventId: string, slug: string) =>
  `${EVENTS_PATH}/${eventKey(eventId, slug)}`;

/** Gönderi sayfası; kimlik Go'nun UUID'si (gönderinin slug'ı yok). */
export const postPath = (postId: string) => `${POSTS_PATH}/${postId}`;

/** Org'un public sayfası; sayfası olmayan tür (üniversite, platform, STK) için `undefined`. */
export function orgPath(kind: string, slug: string): string | undefined {
  if (!slug) return undefined;
  if (kind === 'club') return clubPath(slug);
  if (kind === 'company') return companyPath(slug);
  return undefined;
}

/** Org'un public duyuru listesi (`/kulupler/<slug>/duyurular`); public sayfası olmayan türde `undefined`. */
export function orgPostsPath(kind: string, slug: string): string | undefined {
  const base = orgPath(kind, slug);
  return base ? `${base}/duyurular` : undefined;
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
