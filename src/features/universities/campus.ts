import { datePresetRange, dayKey } from '@/components/koro/dates';
import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import type { EventCardView } from '@/features/events/view';
import { koroEventKart, sortEventCards } from '@/features/public/event-cards';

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
 */
export function campusSections(events: readonly EventCardView[], now: number): CampusSections {
  const cards = sortEventCards(events.map((e) => koroEventKart(e)));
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
