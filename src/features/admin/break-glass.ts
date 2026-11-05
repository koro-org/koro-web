import { z } from 'zod';

import { AdminListUserDeliveriesHeader } from '@/lib/api/generated/zod/notify/notify.zod';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Break-glass erişimi (03 §6.3; WEB-015, WEB-020; saf, birim testli). Destek ve platform yöneticisi kişisel veriyi
 * yalnız o anki bir gerekçeyle okur: gerekçe `X-Koro-Access-Reason` başlığında (10–500 karakter; Go `authz` çözülmüş ve
 * normalleştirilmiş metni sayar), destek kaydı numarası isteğe bağlı `X-Koro-Ticket-Ref`'te. Gerekçe denetim kaydına
 * yazılır ve **ilgili kişiye gösterilir** (güvenlik olayları); bu yüzden başka bir kişinin verisi yazılmaz (formdaki
 * ipucu).
 *
 * **Gerekçe UTF-8 gider (BE-128):** HTTP başlığı ASCII dışını taşımaz (tarayıcı `fetch` Latin-1 dışını reddeder), bu
 * yüzden değer RFC 8187 ext-value'dur: `UTF-8''` + yüzde kodlu UTF-8 (`encodeHeaderText`). Türkçe harfler korunur;
 * Go `httpx.AccessReason` çözer. Metin önce Go'nun `textx.NormalizeText` kuralıyla normalleştirilir (boşluk dizisi
 * teke, sıfır genişlikli görünmezler atılır, NFC); kontrol ya da yön (bidi) karakteri varsa alan hatası (Go 422'si).
 * Destek kaydı numarası çözülmez: yalnız yazdırılabilir ASCII.
 *
 * Başlıklar yalnız bu modülde kurulur (KVKK testi tarar); gerekçe adres çubuğuna, önbelleğe, depoya girmez.
 */
export const ACCESS_REASON_HEADER = 'X-Koro-Access-Reason';
export const TICKET_REF_HEADER = 'X-Koro-Ticket-Ref';

/** Go `authz` gerekçe sınırları (03 §6.3: 10–500 karakter); sözleşmede yalnız açıklamada. */
export const ACCESS_REASON_MIN = 10;
export const ACCESS_REASON_MAX = 500;

/** RFC 8187 ext-value öneki (dil etiketi yok); Go `httpx.accessReasonPrefix`. */
export const UTF8_EXT_PREFIX = "UTF-8''";

const H = AdminListUserDeliveriesHeader.shape;

/** Go `textx` `invisible`: anlamsız sıfır genişlikli karakterler (atılır; ZWJ/ZWNJ kalır). */
const INVISIBLE = /[\u00ad\u200b\u2060\ufeff]/gu;
/** Go `unicode.IsControl` (C0, DEL, C1) ve `bidiControl` (U+202A–202E, U+2066–2069). */
const CONTROL_OR_BIDI = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

/**
 * Serbest metin → Go'nun saklayacağı gerekçe metni (`textx.NormalizeText` ile aynı): boşluk dizisi teke, baştaki ve
 * sondaki boşluk atılır, görünmezler atılır, NFC. Kontrol ya da yön karakteri kalırsa `undefined` (gönderilmez).
 */
export function normalizeReasonText(text: string): string | undefined {
  const spaced = text
    .replace(INVISIBLE, '')
    .replace(/[\s\u0085]+/gu, ' ')
    .trim();
  if (CONTROL_OR_BIDI.test(spaced)) return undefined;
  return spaced.normalize('NFC');
}

/** Metin → başlık değeri (RFC 8187 ext-value). `encodeURIComponent`'in bıraktığı `'()*` da kodlanır (attr-char değil). */
export function encodeHeaderText(text: string): string {
  return (
    UTF8_EXT_PREFIX +
    encodeURIComponent(text).replace(
      /['()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    )
  );
}

/** Karakter sayısı Go'daki gibi kod noktasıyla (`utf8.RuneCountInString`). */
const charCount = (text: string) => [...text].length;

function issue(ctx: z.RefinementCtx, message: string) {
  ctx.addIssue({ code: 'custom', message });
  return z.NEVER;
}

/** Gerekçe alanı: çıktı normalleştirilmiş UTF-8 metin; kodlanmış hâli sözleşmenin ham sınırına da uyar. */
function reasonText() {
  // BE-169: sözleşmede zorunlu başlık (isteğe bağlı sarmalayıcı yok).
  const header = H['X-Koro-Access-Reason'];
  return z.string().transform((value, ctx): string => {
    const text = normalizeReasonText(value);
    if (text === undefined) return issue(ctx, FORM_ERROR_KEYS.format);
    if (text.length === 0) return issue(ctx, FORM_ERROR_KEYS.required);
    const n = charCount(text);
    if (n < ACCESS_REASON_MIN) return issue(ctx, FORM_ERROR_KEYS.tooShort);
    if (n > ACCESS_REASON_MAX || !header.safeParse(encodeHeaderText(text)).success) {
      return issue(ctx, FORM_ERROR_KEYS.tooLong);
    }
    return text;
  });
}

/** Destek kaydı numarası: çözülmeyen başlık, yalnız yazdırılabilir ASCII (sözleşme sınırıyla). */
function ticketRefText() {
  const header = H['X-Koro-Ticket-Ref'].unwrap();
  return z.string().transform((value, ctx): string => {
    const text = value.replace(/\s+/gu, ' ').trim();
    if (!PRINTABLE_ASCII.test(text)) return issue(ctx, FORM_ERROR_KEYS.format);
    if (text.length === 0) return issue(ctx, FORM_ERROR_KEYS.required);
    if (!header.safeParse(text).success) return issue(ctx, FORM_ERROR_KEYS.tooLong);
    return text;
  });
}

/**
 * Gerekçe formunun şeması: `reason` zorunlu (`optionalReason`: rolü gerekçesiz okuyabilen kişi için boş bırakılabilir;
 * ör. DPO'nun rıza kayıtları, 03 §5.5), `ticket_ref` isteğe bağlı. Çıktı düz metindir; başlığa `breakGlassHeaders`
 * kodlayarak yazar.
 */
export function breakGlassSchema({ optionalReason = false }: { optionalReason?: boolean } = {}) {
  const reason = reasonText();
  return z.object({
    reason: optionalReason ? blankAsUndefined(reason.optional()) : reason,
    ticket_ref: blankAsUndefined(ticketRefText().optional()),
  });
}

export type BreakGlassAccess = { reason?: string; ticket_ref?: string };

export const EMPTY_BREAK_GLASS = { reason: '', ticket_ref: '' };

/**
 * İsteğin başlıkları (yalnız dolu olanlar; tek yer). Değerler `breakGlassSchema` çıktısıdır: gerekçe RFC 8187 ile
 * kodlanır, destek kaydı numarası olduğu gibi (ASCII).
 */
export function breakGlassHeaders(access: BreakGlassAccess): Record<string, string> {
  return {
    ...(access.reason ? { [ACCESS_REASON_HEADER]: encodeHeaderText(access.reason) } : {}),
    ...(access.ticket_ref ? { [TICKET_REF_HEADER]: access.ticket_ref } : {}),
  };
}
