/**
 * `<input type="datetime-local">` ↔ ISO zaman, etkinliğin gösterim saat diliminde (Go `display_timezone`, v1'de
 * `Europe/Istanbul`; WEB-010). Girdi saat dilimsizdir ("2026-11-05T19:00"): tarayıcının değil etkinliğin yerel saati
 * sayılır, böylece başka saat dilimindeki yönetici de etkinlik saatini yazar. Dönüşüm `Intl` ile (yaz saati olan
 * bölgelerde de doğru; iki geçişte ilk uygun an). Saf; birim testli.
 */
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function partsIn(timestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

/** Saat diliminin `timestamp` anındaki UTC farkı (dakika). */
function offsetMinutes(timestamp: number, timeZone: string): number {
  const p = partsIn(timestamp, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(timestamp / 60_000) * 60_000) / 60_000);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO → yerel girdi değeri (etkinlik saat diliminde, dakika hassasiyeti); boş/geçersiz → `''`. */
export function toZonedInput(iso: string | undefined, timeZone: string): string {
  if (!iso) return '';
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return '';
  const p = partsIn(timestamp, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Yerel girdi değeri → ISO (UTC, `Z`); biçim dışı → `undefined`. */
export function fromZonedInput(local: string, timeZone: string): string | undefined {
  const m = LOCAL.exec(local);
  if (!m) return undefined;
  const [year, month, day, hour, minute] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  if (Number.isNaN(guess)) return undefined;
  // Önce tahmini andaki fark, sonra bulunan andaki fark (yaz saati geçişi).
  let utc = guess - offsetMinutes(guess, timeZone) * 60_000;
  utc = guess - offsetMinutes(utc, timeZone) * 60_000;
  return new Date(utc).toISOString();
}
