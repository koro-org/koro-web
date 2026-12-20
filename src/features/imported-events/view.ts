import { publicMediaUrl } from '@/features/public/media';
import type { ImportedEventDTO } from '@/lib/api/generated/model';

import { safeHttpUrl } from '@/components/koro/kaynak';
import { EVENTS_PATH } from '@/features/public/paths';

/**
 * Otomatik toplanan etkinlik (BE-210 `kind: imported`; WEB-092). Koro etkinliği **değildir**: kayıt, katılım, beğeni,
 * görsel yok; ayrı bileşenle çizilir. Görünüm izin listesidir ("use cache"e giren tek biçim). Saatler Go'da
 * Europe/Istanbul'dan okunmuş anlardır, aynı dilimde gösterilir.
 */
export const IMPORTED_EVENT_TIME_ZONE = 'Europe/Istanbul';

/** Toplanan etkinliğin public ayrıntı sayfası (`/etkinlikler/toplanan/<id>`; WEB-131: dizine açık, site haritasında). */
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
  /** BE-230: kaynak türü ve Instagram hesabı (kaynak satırı "@hesap · Instagram"). */
  sourceKind?: 'web' | 'instagram';
  sourceHandle?: string;
  /** Kaynağın paylaşım anı (kaynak satırında tarih). */
  sourcePublishedAt?: string;
  /** BE-230: etkinliğin kendi kayıt formu (yalnız http(s)); varsa birincil düğme "Formu aç". */
  registrationUrl?: string;
  /** BE-230: kopyalanmış afiş (yalnız public medya origin'i; `publicMediaUrl`). */
  imageUrl?: string;
  club?: { name: string; slug: string };
  /** Bitti (Go `ended`, BE-242): sayfa "Sona erdi" ile açılır, dizine girmez (WEB-131). */
  ended?: true;
};

/**
 * Kaynak adresi: yalnız mutlak http/https (Go doğruluyor; savunma, bağlantı `href`'e girer). Kural tek yerde:
 * `safeHttpUrl` (WEB-097 `KaynakSatiri` de onu kullanır); bu ad eski çağıranlar için.
 */
export const safeSourceUrl = safeHttpUrl;

/** Public görünüm: yalnız `kind: imported` (savunma); kanıt, güven, durum alanları zaten public DTO'da yok. */
export function toImportedEventView(
  dto: ImportedEventDTO,
  mediaOrigin?: string,
): ImportedEventView | null {
  if (dto.kind !== 'imported') return null;
  const registrationUrl = safeHttpUrl(dto.registration_url);
  const imageUrl = publicMediaUrl(dto.image_url, mediaOrigin);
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
    ...(dto.source_kind ? { sourceKind: dto.source_kind } : {}),
    ...(dto.source_handle ? { sourceHandle: dto.source_handle } : {}),
    ...(dto.source_published_at ? { sourcePublishedAt: dto.source_published_at } : {}),
    ...(registrationUrl ? { registrationUrl } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(dto.ended ? { ended: true as const } : {}),
    ...(dto.club?.slug ? { club: { name: dto.club.name, slug: dto.club.slug } } : {}),
  };
}

export function toImportedEventViews(
  items: readonly ImportedEventDTO[],
  mediaOrigin?: string,
): ImportedEventView[] {
  return items.flatMap((dto) => {
    const view = toImportedEventView(dto, mediaOrigin);
    return view ? [view] : [];
  });
}
