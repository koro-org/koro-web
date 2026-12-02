import type { createFormatter } from 'next-intl';

import type { EventView } from './view';

/**
 * Etkinlik detayının (07 §4.2 D şablonu, WEB-099) saf kararları: kayıt kartındaki tek birincil eylem ve altındaki tek
 * satır (AS §4.3 durum tablosu), tek tarih satırı, takvim dosyası ve harita bağlantısı. Okura özel durum (kaydı var,
 * onay bekliyor) burada değil, önbellek dışındaki kayıt bileşenindedir (`EventRegistration`).
 */

/** "N kişi katılıyor" bu sayının altında yazılmaz (proje k ≥ 10 kuralı; küçük sayı tek tek kişiyi işaret eder). */
export const ATTENDING_MIN = 10;
/** Kalan yer bu sayı ve altındaysa "Son N yer". */
export const LAST_SEATS = 5;

export type CtaNote =
  | { key: 'attending'; count: number }
  | { key: 'lastSeats'; count: number }
  | { key: 'notRequired' }
  | { key: 'full' }
  | { key: 'ended' }
  | { key: 'cancelled'; reason?: string };

/**
 * Kayıt kartının eylemi. `register`: Koro'da kayıt (`waitlist` ise düğme "Bekleme listesine gir"); `calendar`: kayıt
 * gerekmez, birincil düğme "Takvime ekle"; `none`: düğme yok, yalnız satır. Kontenjan ve sayı önbellekli okumadan
 * gelir (en çok birkaç dakika eski); son karar Go'nundur (dolu etkinlikte kayıt bekleme listesine düşer).
 */
export type RegistrationCta =
  | { kind: 'register'; waitlist: boolean; note?: CtaNote }
  | { kind: 'calendar'; note: CtaNote }
  | { kind: 'none'; note: CtaNote };

export function registrationCta(
  event: Pick<
    EventView,
    | 'status'
    | 'requiresRegistration'
    | 'capacity'
    | 'confirmedCount'
    | 'waitlistEnabled'
    | 'cancelReason'
  >,
): RegistrationCta {
  if (event.status === 'cancelled') {
    return {
      kind: 'none',
      note: { key: 'cancelled', ...(event.cancelReason ? { reason: event.cancelReason } : {}) },
    };
  }
  if (event.status === 'completed') return { kind: 'none', note: { key: 'ended' } };
  if (!event.requiresRegistration) return { kind: 'calendar', note: { key: 'notRequired' } };
  const confirmed = event.confirmedCount ?? 0;
  if (event.capacity !== undefined) {
    const left = event.capacity - confirmed;
    if (left <= 0) {
      return event.waitlistEnabled
        ? { kind: 'register', waitlist: true }
        : { kind: 'none', note: { key: 'full' } };
    }
    if (left <= LAST_SEATS) {
      return { kind: 'register', waitlist: false, note: { key: 'lastSeats', count: left } };
    }
  }
  return confirmed >= ATTENDING_MIN
    ? { kind: 'register', waitlist: false, note: { key: 'attending', count: confirmed } }
    : { kind: 'register', waitlist: false };
}

type Formatter = ReturnType<typeof createFormatter>;

const dayOf = (format: Formatter, d: Date, timeZone: string) =>
  `${format.dateTime(d, { weekday: 'short', timeZone })} ${format.dateTime(d, { day: 'numeric', month: 'short', timeZone })}`;
const timeOf = (format: Formatter, d: Date, timeZone: string) =>
  format.dateTime(d, { hour: '2-digit', minute: '2-digit', timeZone });
const dayKey = (format: Formatter, d: Date, timeZone: string) =>
  format.dateTime(d, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });

/**
 * Tek tarih satırı (07 §6.1/8): "Cmt 6 Ara · 19:00–21:00"; ertesi güne taşarsa "Cmt 6 Ara · 22:00 – Paz 7 Ara ·
 * 02:00"; tüm gün "Cmt 6 Ara" (birden çok günse "Cmt 6 Ara – Paz 7 Ara"). Etkinliğin saat diliminde.
 */
export function formatEventWhen(
  format: Formatter,
  {
    startsAt,
    endsAt,
    timeZone,
    allDay = false,
  }: { startsAt: string; endsAt?: string; timeZone: string; allDay?: boolean },
): string {
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : undefined;
  const sameDay = !end || dayKey(format, start, timeZone) === dayKey(format, end, timeZone);
  const startDay = dayOf(format, start, timeZone);
  if (allDay) return sameDay ? startDay : `${startDay} – ${dayOf(format, end!, timeZone)}`;
  const startTime = timeOf(format, start, timeZone);
  if (!end) return `${startDay} · ${startTime}`;
  const endTime = timeOf(format, end, timeZone);
  if (sameDay)
    return startTime === endTime
      ? `${startDay} · ${startTime}`
      : `${startDay} · ${startTime}–${endTime}`;
  return `${startDay} · ${startTime} – ${dayOf(format, end, timeZone)} · ${endTime}`;
}

/** Mobil alt çubuğun kısa tarihi: "Cmt 6 Ara · 19:00" (tüm gün etkinlikte saat yok). */
export function formatEventStart(
  format: Formatter,
  { startsAt, timeZone, allDay = false }: { startsAt: string; timeZone: string; allDay?: boolean },
): string {
  const start = new Date(startsAt);
  const day = dayOf(format, start, timeZone);
  return allDay ? day : `${day} · ${timeOf(format, start, timeZone)}`;
}

/**
 * Harita araması (yeni sekme): yalnız mekân metni gider, kişisel veri yok. Arama yolda (`/maps/search/<metin>`), sorgu
 * dizesinde değil: kaynakta `query=` adı kişisel ölçüt sayılır (`features/admin/kvkk.test.ts`, WEB-FAZ-A).
 */
export function mapSearchUrl(place: string): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(place)}`;
}

const icsText = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsTime = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** RFC 5545 §3.1: 75 sekizliği aşan satır katlanır (UTF-8 karakteri bölünmez). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/**
 * "Takvime ekle" dosyası (iCalendar, tek VEVENT). Sunucuda üretilir, `data:` bağlantısıyla indirilir (istek yok,
 * CSP dışı). `DTSTAMP` başlangıç anıdır: sayfa önbellekli olduğundan "şimdi" kullanılmaz.
 */
export function eventIcs(event: {
  uid: string;
  title: string;
  startsAt: string;
  endsAt?: string;
  url?: string;
  location?: string;
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Koro//Etkinlik//TR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.uid}@koro`,
    `DTSTAMP:${icsTime(event.startsAt)}`,
    `DTSTART:${icsTime(event.startsAt)}`,
    ...(event.endsAt ? [`DTEND:${icsTime(event.endsAt)}`] : []),
    `SUMMARY:${icsText(event.title)}`,
    ...(event.location ? [`LOCATION:${icsText(event.location)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export const icsHref = (ics: string) =>
  `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;

/** Toplanan etkinlik sayfası dizine kapalı (07 §4.2, AY-8); bağlantılar izlenebilir. */
export const IMPORTED_EVENT_ROBOTS = { index: false, follow: true } as const;
