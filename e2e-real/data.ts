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

/**
 * Sağlaması geçerli sentetik TR IBAN'ı (mod-97): banka kodu 99999 (var olmayan banka; koro-backend
 * `db/seed` `CollectionIBAN` ile aynı ibantest kalıbı), ayrılmış hane 0, 16 haneli hesap numarası `account`.
 * Gerçek bir hesaba ait olması amaçlanmaz; para hiçbir yere gitmez (test yığını).
 */
export function syntheticIban(account: number): string {
  const bban = `999990${String(account).padStart(16, '0')}`;
  // T = 29, R = 27; ülke kodu + "00" sona alınıp 97'ye bölünür.
  const check = 98n - (BigInt(`${bban}292700`) % 97n);
  return `TR${String(check).padStart(2, '0')}${bban}`;
}

/** `date` girdisi: bugünden `days` gün önce (UTC gününe göre; Go değer tarihinin gelecekte olmasını reddeder). */
export function pastDate(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
