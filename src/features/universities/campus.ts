import { datePresetRange, dayKey } from '@/components/koro/dates';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import type { EventCardView } from '@/features/events/view';
import type { ImportedEventView } from '@/features/imported-events/view';
import { importedEventKart, koroEventKart, sortEventCards } from '@/features/public/event-cards';

/** Kampüs sayfasının günleri Türkiye saatinde (tarih çipleriyle ve Go'nun gün sınırıyla aynı). */
export const CAMPUS_TIME_ZONE = 'Europe/Istanbul';
/** Şeritteki en çok kart. */
export const CAMPUS_STRIP = 8;

export type CampusSections = {
  events: EtkinlikKartiVerisi[];
  thisWeek: boolean;
  categories: { category: string; count: number }[];
};

/**
 * Kampüs sayfasının bölümleri (saf; WEB-100, AS §4.5). "Bu hafta": bugünden Pazar'a başlayan etkinlikler (tarih
 * çipiyle aynı aralık, `datePresetRange`); bu hafta yoksa yaklaşanların ilki ("Yaklaşan etkinlikler"). Kategoriler:
 * yaklaşan etkinliklerdeki sayılar, çoktan aza (eşitlikte ad sırası); etkinliği olmayan kategori çizilmez.
 * Kampüsten toplanan etkinlikler (`imported`, WEB-092) şeride aynı kartla girer (07 Ç-4); kategori sayılarına girmez:
 * kategori çipi etkinlik listesine gider ve liste toplanan etkinliği kategoriyle süzmez (BE-230 gelene dek).
 */
export function campusSections(
  events: readonly EventCardView[],
  now: number,
  imported: readonly ImportedEventView[] = [],
): CampusSections {
  const cards = sortEventCards([
    ...events.map((e) => koroEventKart(e)),
    ...imported.map((e) => importedEventKart(e)),
  ]);
  const { to } = datePresetRange('bu-hafta', now, CAMPUS_TIME_ZONE);
  const week = cards.filter((card) => dayKey(card.startsAt, CAMPUS_TIME_ZONE) <= to);
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  return {
    events: (week.length > 0 ? week : cards).slice(0, CAMPUS_STRIP),
    thisWeek: week.length > 0,
    categories: [...counts]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)),
  };
}

/** Kampüs sayfasının gün listesindeki en çok kart (S1 `koro-uni-liste`). */
export const CAMPUS_LIST = 24;

/**
 * Kampüs sayfasının gün listesi (koro-design S1 `universite`, WEB-109): Koro ve toplanan yaklaşan etkinlikler tek
 * listede, başlangıca göre, en çok `CAMPUS_LIST`. Günlere bölme `groupByDay` ile (çağıranda).
 */
export function campusCards(
  events: readonly EventCardView[],
  imported: readonly ImportedEventView[] = [],
): EtkinlikKartiVerisi[] {
  return sortEventCards([
    ...events.map((e) => koroEventKart(e)),
    ...imported.map((e) => importedEventKart(e)),
  ]).slice(0, CAMPUS_LIST);
}
