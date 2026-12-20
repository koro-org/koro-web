import type { createFormatter } from 'next-intl';

import type { EventView } from './view';

/**
 * Etkinlik detayının (07 §4.2 D şablonu, WEB-099) saf kararları: kayıt kartındaki tek birincil eylem ve altındaki tek
 * satır (AS §4.3 durum tablosu), tek tarih satırı, takvim dosyası ve harita bağlantısı. Okura özel durum (kaydı var,
 * onay bekliyor) burada değil, önbellek dışındaki kayıt bileşenindedir (`EventRegistration`).
 */

/** "N kişi katılıyor" bu sayının altında yazılmaz (proje k ≥ 10 kuralı; küçük sayı tek tek kişiyi işaret eder). */
export const ATTENDING_MIN = 10;

/** Kaydın açılış, kapanış ya da iptal sınırı: an + etkinliğin saat dilimi + kararın verildiği an ("bugün/yarın"). */
export type CtaMoment = { at: string; timeZone: string; now: string };

export type CtaNote =
  | { key: 'attending'; count: number }
  | { key: 'notRequired' }
  | { key: 'registrationClosed' }
  | ({ key: 'registrationNotOpen' } & Partial<CtaMoment>)
  | ({ key: 'registrationDeadline' } & CtaMoment)
  | { key: 'eventUnavailable' }
  | { key: 'full' }
  | { key: 'ended' }
  | { key: 'cancelled'; reason?: string };

/**
 * Kayıt kartının eylemi. `register`: Koro'da kayıt (`waitlist` ise düğme "Bekleme listesine gir"); `calendar`: kayıt
 * gerekmez, birincil düğme "Takvime ekle"; `closed`: yeni kayıt alınmaz (kontenjan doldu, bekleme listesi yok) ama
 * okurun **kendi kaydı** varsa o gösterilir (WEB-175 K02: son yeri alan öğrenci biletine buradan da gider); `none`:
 * düğme yok, yalnız satır (iptal, sona erdi; kayıt durumundan önce gelir). Kontenjan ve sayı önbellekli okumadan gelir
 * (en çok birkaç dakika eski); son karar Go'nundur. Elle onaylı etkinlikte Go dolulukta da başvuruyu "onay bekliyor"a
 * alır (bekleme listesine değil; K04): düğme kayıt, satır "Kontenjan doldu".
 */
export type RegistrationCta =
  | { kind: 'register'; waitlist: boolean; note?: CtaNote }
  | { kind: 'calendar'; note: CtaNote }
  | { kind: 'closed'; note: CtaNote }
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
    | 'registrationMode'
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
    // "Son N yer" yazılmaz (koro-design metin kuralı); dolunca bekleme listesi ya da "Kontenjan doldu".
    if (left <= 0) {
      if (event.registrationMode === 'manual') {
        return { kind: 'register', waitlist: false, note: { key: 'full' } };
      }
      return event.waitlistEnabled
        ? { kind: 'register', waitlist: true, note: { key: 'full' } }
        : { kind: 'closed', note: { key: 'full' } };
    }
  }
  return confirmed >= ATTENDING_MIN
    ? { kind: 'register', waitlist: false, note: { key: 'attending', count: confirmed } }
    : { kind: 'register', waitlist: false };
}

/** Kayıt penceresinin zamanları (etkinlik görünümünden; önbellekli sayfa bunları taşır, kararı istek anı verir). */
export type RegistrationTiming = Pick<
  EventView,
  'startsAt' | 'endsAt' | 'timeZone' | 'registrationOpensAt' | 'registrationClosesAt'
>;

export type RegistrationGate = { open: true; deadline?: CtaNote } | { open: false; note: CtaNote };

/**
 * Yeni kaydın **istek anındaki** durumu (WEB-175 K03; Go `registrationOpen` + `admit` ile aynı sınırlar): bitişten
 * itibaren "Etkinlik sona erdi", kapanış anından itibaren "kayıt süresi sona erdi", açılıştan önce "Kayıt … açılıyor",
 * bekleme listesine yalnız başlangıçtan önce girilir (sonra "Kontenjan doldu"). Açıksa ve kapanış biliniyorsa "Son
 * kayıt: …" satırı. Önbellekli sayfaya yazılmaz: yalnız istek başına çizilen kayıt deliğinde çağrılır. Okurun mevcut
 * kaydı bu karardan önce gelir (çağıran denetler).
 */
export function registrationGate(
  timing: RegistrationTiming,
  { waitlist, now }: { waitlist: boolean; now: number },
): RegistrationGate {
  const nowIso = new Date(now).toISOString();
  const moment = (at: string): CtaMoment => ({ at, timeZone: timing.timeZone, now: nowIso });
  if (Date.parse(timing.endsAt) <= now) return { open: false, note: { key: 'ended' } };
  const closes = timing.registrationClosesAt;
  if (closes && Date.parse(closes) <= now) {
    return { open: false, note: { key: 'registrationClosed' } };
  }
  const opens = timing.registrationOpensAt;
  if (opens && Date.parse(opens) > now) {
    return { open: false, note: { key: 'registrationNotOpen', ...moment(opens) } };
  }
  if (waitlist && Date.parse(timing.startsAt) <= now) {
    return { open: false, note: { key: 'full' } };
  }
  return closes
    ? { open: true, deadline: { key: 'registrationDeadline', ...moment(closes) } }
    : { open: true };
}

type Formatter = ReturnType<typeof createFormatter>;

/** "Pzt 7 Ara": gün adı önde (tek biçimlendirmede Türkçe "7 Ara Pzt" yazar), bu yüzden iki parça. */
export const formatEventDay = (format: Formatter, d: Date, timeZone: string) =>
  `${format.dateTime(d, { weekday: 'short', timeZone })} ${format.dateTime(d, { day: 'numeric', month: 'short', timeZone })}`;
/** "19:00": etkinliğin saat diliminde. */
export const formatEventTime = (format: Formatter, d: Date, timeZone: string) =>
  format.dateTime(d, { hour: '2-digit', minute: '2-digit', timeZone });
/** Takvim günü anahtarı (etkinliğin saat diliminde); iki anın aynı güne düşüp düşmediği. */
export const dayKey = (format: Formatter, d: Date, timeZone: string) =>
  format.dateTime(d, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });

/**
 * Türkçe saat ekinin ünlü ve ünsüz uyumu ("10:00'da", "18:00'de", "14:00'te", "21:40'ta"): saat okunuşunun son
 * sözcüğüne göre (dakika sıfırsa saat, değilse dakika okunur).
 */
export function hourSuffix(hours: number, minutes: number): 'da' | 'de' | 'ta' | 'te' {
  const n = minutes === 0 ? hours : minutes;
  const ones = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'] as const;
  const tens = ['da', 'da', 'de', 'da', 'ta', 'de'] as const;
  return n % 10 !== 0 ? ones[n % 10]! : tens[Math.floor(n / 10)]!;
}

/**
 * Kayıt sınırının okunuşu (WEB-175 K03): etkinliğin saat diliminde "bugün", "yarın" ya da "Cmt 8 May" + "10:00" ve
 * Türkçe saat eki. "Bugün/yarın" kararın verildiği andan (`now`) hesaplanır; metin önbelleğe girmez.
 */
export function formatMoment(
  format: Formatter,
  { at, timeZone, now }: CtaMoment,
): { day: 'today' | 'tomorrow' | 'date'; date: string; time: string; suffix: string } {
  const when = new Date(at);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(when)
      .map((p) => [p.type, p.value]),
  );
  const today = dayKey(format, new Date(now), timeZone);
  const tomorrow = dayKey(format, new Date(Date.parse(now) + 86_400_000), timeZone);
  const target = dayKey(format, when, timeZone);
  return {
    day: target === today ? 'today' : target === tomorrow ? 'tomorrow' : 'date',
    date: formatEventDay(format, when, timeZone),
    time: formatEventTime(format, when, timeZone),
    suffix: hourSuffix(Number(parts.hour), Number(parts.minute)),
  };
}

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
  const startDay = formatEventDay(format, start, timeZone);
  if (allDay) return sameDay ? startDay : `${startDay} – ${formatEventDay(format, end!, timeZone)}`;
  const startTime = formatEventTime(format, start, timeZone);
  if (!end) return `${startDay} · ${startTime}`;
  const endTime = formatEventTime(format, end, timeZone);
  if (sameDay)
    return startTime === endTime
      ? `${startDay} · ${startTime}`
      : `${startDay} · ${startTime}–${endTime}`;
  return `${startDay} · ${startTime} – ${formatEventDay(format, end, timeZone)} · ${endTime}`;
}

/** Mobil alt çubuğun kısa tarihi: "Cmt 6 Ara · 19:00" (tüm gün etkinlikte saat yok). */
export function formatEventStart(
  format: Formatter,
  { startsAt, timeZone, allDay = false }: { startsAt: string; timeZone: string; allDay?: boolean },
): string {
  const start = new Date(startsAt);
  const day = formatEventDay(format, start, timeZone);
  return allDay ? day : `${day} · ${formatEventTime(format, start, timeZone)}`;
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
