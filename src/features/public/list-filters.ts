import type { SearchParams } from '@/features/org/list';

export type { SearchParams };

/**
 * Public liste süzgeçlerinin saf ortakları (WEB-069). Süzgeç adreste durur (`<form method="get">`, JS'siz çalışır),
 * parametre adları Türkçe, değerler kişisel olmayan katalog ölçütleridir (Go `personalquery` izin listesi: `q`).
 * Okuyucular Go'nun reddedeceği değeri **yok sayar**: liste uçlarında 4xx "yok" sayılıp sayfa 404'e düştüğünden elle
 * yazılmış `?ara=a` ya da `?baslangic=2026-02-31` süzgeçsiz listeyi açmalı.
 */
export const SEARCH_PARAM = 'ara';
export const CATEGORY_PARAM = 'kategori';
export const FORMAT_PARAM = 'bicim';
export const CITY_PARAM = 'sehir';
export const UNIVERSITY_PARAM = 'universite';
export const CLUB_PARAM = 'kulup';
export const FROM_PARAM = 'baslangic';
export const TO_PARAM = 'bitis';
export const CLAIMED_PARAM = 'sahiplenme';
export const SECTOR_PARAM = 'sektor';

/** Go `cleanQuery`: `q` 2-100 karakter (karakter = kod noktası). */
export const SEARCH_MIN_LENGTH = 2;

const first = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw);

/** Go `textx.NormalizeText` denetim ve yön karakterli metni reddeder (422). */
const REJECTED_CHARS = /[\p{Cc}\p{Cf}]/u;

/** Tek satır serbest metin: NFC + kırpma; `min`..`max` kod noktası dışında ya da reddedilecek karakterliyse yok. */
export function filterText(
  search: SearchParams,
  name: string,
  { min = 1, max }: { min?: number; max: number },
): string | undefined {
  const value = first(search[name])?.normalize('NFC').trim();
  if (!value || REJECTED_CHARS.test(value)) return undefined;
  const length = [...value].length;
  return length >= min && length <= max ? value : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function filterUuid(search: SearchParams, name: string): string | undefined {
  const value = first(search[name]);
  return value && UUID.test(value) ? value : undefined;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `<input type="date">` değeri: takvimde gerçek gün, makul yıl (Go `time.DateOnly` 02-31'i reddeder). */
export function filterDay(search: SearchParams, name: string): string | undefined {
  const value = first(search[name]);
  const match = value ? DAY.exec(value) : null;
  if (!value || !match) return undefined;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  if (year < 2000 || year > 2100) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : undefined;
}

/** Go `bitiş ≤ başlangıç`ı reddeder (422): ters girilen aralık düzeltilir (tek gün geçerli: bitiş o günün sonudur). */
export function orderedDays(from?: string, to?: string): { from?: string; to?: string } {
  return from && to && to < from ? { from: to, to: from } : { from, to };
}

/**
 * Tanımsız alanları atar, alan sırası sabit kalır: süzgeç nesnesi "use cache" anahtarına girer, aynı süzgeç aynı
 * anahtarı vermeli.
 */
export function compactFilters<T extends object>(filters: T): T {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  ) as T;
}

/** Etkin süzgeçlerin adres sorgusu (alan → Türkçe parametre): sonraki sayfa bağlantısı süzgeçleri bununla taşır. */
export function listFilterQuery<K extends string>(
  filters: Partial<Record<K, string>>,
  params: Readonly<Record<K, string>>,
): Record<string, string> {
  return Object.fromEntries(
    (Object.keys(params) as K[]).flatMap((key) => {
      const value = filters[key];
      return value ? [[params[key], value]] : [];
    }),
  );
}

/** Adres süzgeç parametresi taşıyor mu (boş ya da geçersiz değer de sayılır): böyle adres dizine girmez. */
export function hasFilterParam(search: SearchParams, params: readonly string[]): boolean {
  return params.some((name) => search[name] !== undefined);
}
