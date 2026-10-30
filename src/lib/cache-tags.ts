/**
 * Public sayfaların "use cache" etiketleri. **Adlar Go göndericisiyle birebir** (koro-backend
 * `internal/platform/webcache`, BE-106): Go public içerik değişince bu etiketleri imzalı
 * `POST /api/revalidate` ile geçersiz kılar (`src/lib/revalidate.ts`). Bir tarafta ad değişirse öteki de değişir.
 *
 *   club:<slug>     kulüp sayfası                 company:<slug>  şirket sayfası
 *   event:<slug>    etkinlik sayfası              sitemap         sitemap.xml listeleri
 *   post:<post_id>  gönderi sayfası (BE-149/WEB-040; kimlik UUID, küçük harf)
 *
 * Go, etkinlik değişince `event:<slug>` + düzenleyen org etiketini gönderir; org (ad, logo, doğrulama)
 * değişince YALNIZ org etiketini. Bu yüzden etkinlik sayfası verisi düzenleyen org etiketini de taşır
 * (`eventPageTags`): org değişince o org'un bütün etkinlik sayfaları da yenilenir (Go'da fan-out gerekmez).
 * Gönderi de aynı kalıpta: Go gönderi değişince (yayın, düzenleme, silme, moderasyon) `post:<id>` + yayınlayan
 * kuruluşun etiketini gönderir; gönderi sayfası verisi ikisini de taşır (`postPageTags`), kuruluş sayfasındaki
 * duyuru listesi yalnız kuruluş etiketini.
 */
export const SITEMAP_TAG = 'sitemap';

/** Go'daki `orgs.Kind` değerlerinden public sayfası olanlar (üniversite/platform sayfası yok). */
export type PublicOrgKind = 'club' | 'company';

export const clubTag = (slug: string) => `club:${slug}`;
export const companyTag = (slug: string) => `company:${slug}`;
export const eventTag = (slug: string) => `event:${slug}`;
export const postTag = (postId: string) => `post:${postId}`;

/** Org'un sayfa etiketi; public sayfası olmayan tür için `undefined`. */
export function orgTag(kind: string, slug: string): string | undefined {
  if (!slug) return undefined;
  if (kind === 'club') return clubTag(slug);
  if (kind === 'company') return companyTag(slug);
  return undefined;
}

/**
 * Etkinlik sayfası verisinin etiketleri: `cacheTag(...eventPageTags(slug, organizer))`. `organizer`, Go
 * yanıtındaki düzenleyen org (tür + slug); üniversite düzenleyiciyse yalnız etkinlik etiketi kalır.
 */
export function eventPageTags(
  eventSlug: string,
  organizer?: { kind: string; slug: string } | null,
): string[] {
  const tags = [eventTag(eventSlug)];
  const org = organizer ? orgTag(organizer.kind, organizer.slug) : undefined;
  if (org) tags.push(org);
  return tags;
}

/**
 * Gönderi sayfası verisinin etiketleri: `cacheTag(...postPageTags(id, yazar))`. `author`, Go yanıtındaki yayınlayan
 * kuruluş (tür + slug); public sayfası olmayan türde yalnız gönderi etiketi kalır.
 */
export function postPageTags(
  postId: string,
  author?: { kind: string; slug: string } | null,
): string[] {
  const tags = [postTag(postId)];
  const org = author ? orgTag(author.kind, author.slug) : undefined;
  if (org) tags.push(org);
  return tags;
}
