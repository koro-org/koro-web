import type { ImportedEventDTO } from '@/lib/api/generated/model';

import { EVENTS_PATH } from '@/features/public/paths';

/**
 * Otomatik toplanan etkinlik (BE-210 `kind: imported`; WEB-092). Koro etkinliği **değildir**: kayıt, katılım, beğeni,
 * görsel yok; ayrı bileşenle çizilir. Görünüm izin listesidir ("use cache"e giren tek biçim). Saatler Go'da
 * Europe/Istanbul'dan okunmuş anlardır, aynı dilimde gösterilir.
 */
export const IMPORTED_EVENT_TIME_ZONE = 'Europe/Istanbul';

/** Toplanan etkinliğin public ayrıntı sayfası (`/etkinlikler/toplanan/<id>`; dizine kapalı, site haritasında yok). */
export const importedEventPath = (id: string) => `${EVENTS_PATH}/toplanan/${id}`;

export type ImportedEventView = {
  id: string;
  title: string;
  startsAt: string;
  endsAt?: string;
  allDay: boolean;
  category: string;
  locationText?: string;
  /** Yalnız http(s) kaynak adresi; başka şema (javascript:, data: …) bağlantı olmaz. */
  sourceUrl?: string;
  sourceHost: string;
  club?: { name: string; slug: string };
};

/** Kaynak adresi: yalnız mutlak http/https (Go doğruluyor; savunma, bağlantı `href`'e girer). */
export function safeSourceUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Public görünüm: yalnız `kind: imported` (savunma); kanıt, güven, durum alanları zaten public DTO'da yok. */
export function toImportedEventView(dto: ImportedEventDTO): ImportedEventView | null {
  if (dto.kind !== 'imported') return null;
  return {
    id: dto.id,
    title: dto.title,
    startsAt: dto.starts_at,
    ...(dto.ends_at ? { endsAt: dto.ends_at } : {}),
    allDay: dto.all_day,
    category: dto.category,
    ...(dto.location_text ? { locationText: dto.location_text } : {}),
    ...(safeSourceUrl(dto.source_url) ? { sourceUrl: safeSourceUrl(dto.source_url) } : {}),
    sourceHost: dto.source_host,
    ...(dto.club?.slug ? { club: { name: dto.club.name, slug: dto.club.slug } } : {}),
  };
}

export function toImportedEventViews(items: readonly ImportedEventDTO[]): ImportedEventView[] {
  return items.flatMap((dto) => {
    const view = toImportedEventView(dto);
    return view ? [view] : [];
  });
}
