import { GetFeedKindItem } from '@/lib/api/generated/model';

/**
 * Gönderi türü süzgeci (BE-191, WEB-084): akış (`getFeed`) ve kuruluşun duyuru listesi (`listPosts`) `kind`
 * parametresini tekrarlanabilir alır (en çok 4). Adreste tek değerli, Türkçe bir sekme anahtarı durur (`?tur=firsat`);
 * Go'ya giden tür kümesi bu tablodan çıkar. Tanımadığımız değer yok sayılır (süzgeçsiz liste; Go 422'sine düşmez).
 *
 * Go imleci sekme/org + **kanonik** tür kümesine bağlar: aynı küme farklı sırada aynı süzgeçtir. Tür listesi her
 * yerde sözleşme sırasıyla gider (`canonicalKinds`), böylece "use cache" anahtarı da aynı kümede aynı kalır.
 */
export type PostKind = GetFeedKindItem;

export const KIND_PARAM = 'tur';

/** Sözleşmedeki sıra (kanonik sıra). */
export const POST_KINDS = Object.values(GetFeedKindItem) as readonly PostKind[];

/** Sözleşmenin üst sınırı (`maxItems: 4`). */
export const MAX_KINDS = 4;

/** Sekme anahtarı → Go türleri; çeviri anahtarı `feed.kinds.<label>`. Her tür tam bir sekmede (birim testi). */
export const KIND_FILTERS = {
  etkinlik: { kinds: ['event_share'], label: 'events' },
  firsat: { kinds: ['opportunity_call'], label: 'opportunities' },
  gonderi: { kinds: ['text', 'image'], label: 'posts' },
} as const satisfies Record<string, { kinds: readonly PostKind[]; label: string }>;

export type KindFilter = keyof typeof KIND_FILTERS;

const FILTER_KEYS = Object.keys(KIND_FILTERS) as KindFilter[];

/** Tekrarı atar, sözleşme sırasına dizer, en çok `MAX_KINDS`. */
export function canonicalKinds(kinds: readonly string[]): PostKind[] {
  const set = new Set(kinds);
  return POST_KINDS.filter((kind) => set.has(kind)).slice(0, MAX_KINDS);
}

/** Adresteki sekme anahtarı; bilinmeyen, boş ya da dizi dışı değer → süzgeç yok. */
export function readKindFilter(raw: string | string[] | undefined): KindFilter | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return FILTER_KEYS.find((key) => key === value);
}

/** Go'ya gidecek kanonik tür kümesi; süzgeç yoksa `undefined` (parametre hiç gitmez = bütün türler). */
export function kindsOf(filter: KindFilter | undefined): PostKind[] | undefined {
  return filter ? canonicalKinds(KIND_FILTERS[filter].kinds) : undefined;
}

/** Sonraki sayfa ve sekme bağlantıları için adres sorgusu. */
export function kindQuery(filter: KindFilter | undefined): Record<string, string> {
  return filter ? { [KIND_PARAM]: filter } : {};
}

/** Sekme listesi: önce "Tümü" (süzgeçsiz), sonra tablo sırası. */
export const KIND_TABS: readonly (KindFilter | undefined)[] = [undefined, ...FILTER_KEYS];
