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

/**
 * Yüklenecek sentetik kanıt belgesi (banka hesabı kanıtı, transfer/EFT dekontu; WEB-064): tek sayfalık geçerli PDF
 * (Go içerik baytlarını `%PDF-` ile tanır, `internal/files`). Playwright `setInputFiles` biçiminde. Metin ASCII ve
 * sentetiktir; gerçek bir hesap ya da işlem değildir.
 */
export function syntheticPdf(name: string, text: string) {
  const line = text.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '');
  const content = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(pdf, 'latin1') };
}

/** Metinle başlayan erişilebilir ad (ör. `"Sipariş {orderNo}: {amount}"` şablonunun tutarsız başı). */
export function startsWith(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
}
