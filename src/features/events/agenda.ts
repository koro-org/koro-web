import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { addDays, dayKey } from '@/components/koro/dates';
import type { SearchParams } from '@/features/public/list-filters';

/**
 * Etkinlik keşfinin tarih penceresi (WEB-098; 07 §4.1 HL): Koro etkinlikleri ve otomatik toplanan etkinlikler aynı gün
 * aralığında iki uçtan okunur, başlangıca göre birleşip gün başlıklarıyla gruplanır. Sayfa numarası yok: "Daha fazla
 * göster" pencereyi 14 gün uzatır (`?pencere=2` → 28 gün). Saf; gün sınırları Türkiye saatinde (liste süzgecinin
 * `baslangic`/`bitis` günleri ve Go'nun YYYY-MM-DD yorumu da Europe/Istanbul).
 */
export const AGENDA_TIME_ZONE = 'Europe/Istanbul';
export const WINDOW_DAYS = 14;
/** Pencere sayısı parametresi (kişisel olmayan, Türkçe ad). */
export const WINDOW_PARAM = 'pencere';
/** En çok 26 pencere (≈ 1 yıl): adresle sınırsız okuma yaptırılmaz. */
export const MAX_WINDOWS = 26;

/** `?pencere=` değeri: 1..`MAX_WINDOWS` tamsayı, yoksa ya da geçersizse 1, üstündeyse en çok. */
export function readWindowCount(search: SearchParams): number {
  const raw = search[WINDOW_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d{1,3}$/.test(value)) return 1;
  return Math.min(Math.max(Number(value), 1), MAX_WINDOWS);
}

/**
 * İki uç dahil. Bugünden başlayan pencerede önceki günden sürenleri de alırız. Açıkça geçmişi
 * kapsayan bir aralıkta bitiş saati aranmaz ve kartlar gerçek başlangıç gününde kalır.
 */
export type AgendaWindow = {
  /** Yaklaşanlar için istek anı. Geçmiş aramasında yok. Önbellek anahtarına girmez. */
  now?: number;
  from?: string;
  to: string;
  /** Pencere kullanıcının bitiş gününe dayandı: "Daha fazla göster" yok. */
  bounded: boolean;
  /** Pencerenin bittiği yerde kullanıcının bitişi (devam yoklamasının üst sınırı). */
  limit?: string;
};

export function agendaWindow(
  range: { from?: string; to?: string },
  count: number,
  now: number,
): AgendaWindow {
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const start = range.from ?? today;
  const end = addDays(start, WINDOW_DAYS * count - 1);
  const historical = start < today || (range.to !== undefined && range.to < today);
  const base = {
    ...(historical ? {} : { now }),
    ...(start !== today ? { from: start } : {}),
  };
  if (range.to && range.to <= end) return { ...base, to: range.to, bounded: true };
  return { ...base, to: end, bounded: false, ...(range.to ? { limit: range.to } : {}) };
}

/** Bir günün etkinlikleri; `day` YYYY-MM-DD (Türkiye saati). */
export type AgendaDay = { day: string; events: EtkinlikKartiVerisi[] };

/** Önbellekteyken bitenler de düşer. Toplananlarda bitiş yoksa Go listesindeki gibi başlangıç esas. */
export function isUpcoming(event: Pick<EtkinlikKartiVerisi, 'startsAt' | 'endsAt'>, now: number) {
  return Date.parse(event.endsAt ?? event.startsAt) > now;
}

/** Sıralı kartları günlere ayırır. Yalnız yaklaşan listesinde dünden sürenler "Bugün" altında. */
export function groupByDay(events: readonly EtkinlikKartiVerisi[], now?: number): AgendaDay[] {
  const today = now === undefined ? undefined : dayKey(now, AGENDA_TIME_ZONE);
  const days: AgendaDay[] = [];
  for (const event of events) {
    if (now !== undefined && !isUpcoming(event, now)) continue;
    const start = dayKey(event.startsAt, AGENDA_TIME_ZONE);
    const day = today && start < today ? today : start;
    const card = day === start ? event : { ...event, ongoing: true };
    const last = days.at(-1);
    if (last?.day === day) last.events.push(card);
    else days.push({ day, events: [card] });
  }
  return days;
}
