/**
 * Keşif bileşenlerinin saf tarih yardımcıları (WEB-097). Saat dilimi her zaman açık verilir (etkinlikte Go'nun
 * `display_timezone`'u, toplanan etkinlikte Europe/Istanbul); sunucu ve tarayıcının yerel saati kullanılmaz. Gün
 * "YYYY-MM-DD" biçiminde döner: liste süzgecinin `baslangic`/`bitis` değerleriyle (`filterDay`) aynı biçim.
 */

/** Liste sayfalarının tarih çipi parametresi (`/etkinlikler?tarih=bu-hafta`; kişisel olmayan, Türkçe değer). */
export const DATE_PARAM = 'tarih';

/** Tarih çipleri (07 §4.1): sıra ekrandaki sıradır. */
export const DATE_PRESETS = ['bugun', 'yarin', 'hafta-sonu', 'bu-hafta'] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const isDatePreset = (value: unknown): value is DatePreset =>
  typeof value === 'string' && (DATE_PRESETS as readonly string[]).includes(value);

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** Anın verilen saat dilimindeki takvim günü ("YYYY-MM-DD"). */
export function dayKey(value: Date | string | number, timeZone: string): string {
  let format = dayFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dayFormatters.set(timeZone, format);
  }
  return format.format(new Date(value));
}

const DAY_MS = 86_400_000;
const toUtcDay = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromUtcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Güne `n` gün ekler (takvim aritmetiği; yaz saati etkilemez). */
export const addDays = (day: string, n: number) => fromUtcDay(toUtcDay(day) + n * DAY_MS);

/** Haftanın günü, Pazartesi = 0 … Pazar = 6 (Türkiye'de hafta Pazartesi başlar). */
const weekdayIndex = (day: string) => (new Date(toUtcDay(day)).getUTCDay() + 6) % 7;

/**
 * Tarih çipinin gün aralığı (iki uç dahil). "Hafta sonu" önümüzdeki Cumartesi–Pazar'dır; hafta sonundaysak bugünden
 * Pazar'a. "Bu hafta" bugünden bu haftanın Pazar'ına. Liste okuyucusu (WEB-098) bunu `starts_from/starts_to`'ya
 * çevirir.
 */
export function datePresetRange(
  preset: DatePreset,
  now: Date | number,
  timeZone: string,
): { from: string; to: string } {
  const today = dayKey(now, timeZone);
  const weekday = weekdayIndex(today);
  const sunday = addDays(today, 6 - weekday);
  switch (preset) {
    case 'bugun':
      return { from: today, to: today };
    case 'yarin': {
      const tomorrow = addDays(today, 1);
      return { from: tomorrow, to: tomorrow };
    }
    case 'hafta-sonu':
      return { from: weekday >= 5 ? today : addDays(today, 5 - weekday), to: sunday };
    case 'bu-hafta':
      return { from: today, to: sunday };
  }
}

/** İki an aynı takvim gününde mi (verilen saat diliminde). */
export const sameDay = (a: Date | string | number, b: Date | string | number, timeZone: string) =>
  dayKey(a, timeZone) === dayKey(b, timeZone);
