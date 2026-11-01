import { randomInt } from 'node:crypto';

/** `messages/tr.json` şablonundaki `{ad}` / `{ad, number}` yer tutucularını doldurur (yalnız düz değerler). */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)(?:,\s*number)?\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}

/**
 * Sağlaması geçerli rastgele VKN (10 hane; koro-backend `internal/platform/taxid.ValidVKN` ile aynı algoritma).
 * Sentetik: gerçek bir mükellefe ait olması amaçlanmaz.
 */
export function validVkn(): string {
  const digits = [randomInt(1, 10), ...Array.from({ length: 8 }, () => randomInt(0, 10))];
  let sum = 0;
  digits.forEach((d, i) => {
    const t = (d + 10 - (i + 1)) % 10;
    sum += t === 9 ? 9 : (t * 2 ** (9 - i)) % 9;
  });
  return `${digits.join('')}${(10 - (sum % 10)) % 10}`;
}

/** `datetime-local` girdisi: bugünden `days` gün sonra, saat `hour`:00 (tarayıcının saat diliminde yorumlanır). */
export function localDateTime(days: number, hour: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}
