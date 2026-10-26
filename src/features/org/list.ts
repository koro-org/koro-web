/**
 * Org paneli listelerinin süzgeçleri (saf; birim testli). Süzgeç değerleri Go'nun enum değerleridir (kişisel veri
 * değil); parametre adları Türkçe. Bilinmeyen değer yok sayılır (API'ye gitmez). İmleç URL'ye girmez: kişisel
 * listelerde devam `useCursorPages` ile istemcide.
 */
export const STATUS_PARAM = 'durum';
export const ROLE_PARAM = 'rol';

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
