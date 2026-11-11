import { isUuid } from '@/lib/ids';

/**
 * Org paneli listelerinin süzgeçleri (saf; birim testli). Süzgeç değerleri Go'nun enum değerleridir (kişisel veri
 * değil); parametre adları Türkçe. Bilinmeyen değer yok sayılır (API'ye gitmez). İmleç URL'ye girmez: kişisel
 * listelerde devam `useCursorPages` ile istemcide.
 */
export const STATUS_PARAM = 'durum';
export const ROLE_PARAM = 'rol';
/**
 * Etkinlik süzgeci (BE-199 `event_id`; şirket siparişleri, satıcı satışları). Adı panel istatistiklerinin etkinlik
 * süzgeciyle aynı (`STATS_FILTER_PARAMS.event_id`, WEB-085).
 */
export const EVENT_PARAM = 'etkinlik';
/**
 * Vergi kimliği kararı bekleyen şirketler (yönetimin kuruluş listesi `adminListOrgs` `tax_id_review=true`, BE-206;
 * WEB-091): değer `1` (`flagParam`). Kuyruk kartı ve bildirim bağlantısı (`/admin/orgs?tax_id_review=true`) aynı süzgece.
 */
export const TAX_ID_REVIEW_PARAM = 'vergi-incelemesi';

export const ORG_PAGE_SIZE = 25;

export type SearchParams = Record<string, string | string[] | undefined>;

export function enumParam<T extends string>(
  search: SearchParams,
  name: string,
  allowed: readonly T[],
): T | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/**
 * Kimlik süzgeci (etkinlik …): yalnız UUID biçimi geçer, gerisi yok sayılır (Go'nun 422 `validation_failed`'ına hiç
 * gitmez). Bilinmeyen ya da başka kuruluşun kimliği Go'da boş listedir (BE-199), hata değil.
 */
export function idParam(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && isUuid(value) ? value : undefined;
}

/** Süzgeç bağlantısının sorgusu: diğer süzgeçler korunur, `value` yoksa parametre düşer. */
export function filterQuery(
  current: Readonly<Record<string, string | undefined>>,
  name: string,
  value: string | undefined,
): Record<string, string> {
  const next: Record<string, string | undefined> = { ...current, [name]: value };
  return Object.fromEntries(
    Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])),
  );
}
