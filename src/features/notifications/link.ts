import { clubPath } from '@/features/public/paths';
import { LEGACY_CLUB_PATTERN, matchAppLink, webRouteOf } from '@/lib/app-links';
import { isUuid } from '@/lib/ids';

/**
 * Bildirimin `link_path`'i → web bağlantısı. Eşleme tek tablodadır (`@/lib/app-links`, sözleşmenin
 * `x-koro-link-paths` kataloğundan); web karşılığı olmayan ya da biçim dışı yol bağlantı olmaz (bildirim metni yine
 * görünür). Eski biçim `/clubs/{club_org_id}` (BE-122 öncesi) kulüp kimliğiyle gelir: slug `clubSlug` ile (public,
 * önbellekli `getClub`) bulunur; bulunamazsa bağlantı yok.
 */
export type ClubSlugLookup = (clubId: string) => Promise<string | undefined>;

export async function notificationHref(
  linkPath: string | undefined,
  clubSlug: ClubSlugLookup,
): Promise<string | undefined> {
  const match = matchAppLink(linkPath);
  if (!match) return undefined;
  if (match.pattern === LEGACY_CLUB_PATTERN) {
    const id = match.params.club_org_id;
    const slug = id && isUuid(id) ? await clubSlug(id).catch(() => undefined) : undefined;
    return slug ? clubPath(slug) : undefined;
  }
  return webRouteOf(match);
}
