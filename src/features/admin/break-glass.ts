import { z } from 'zod';

import { AdminListUserDeliveriesHeader } from '@/lib/api/generated/zod/notify/notify.zod';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Break-glass erişimi (03 §6.3; WEB-015; saf, birim testli). Destek ve platform yöneticisi kişisel veriyi yalnız o
 * anki bir gerekçeyle okur: gerekçe `X-Koro-Access-Reason` başlığında (10–500 karakter; Go `authz` boşlukları kırpıp
 * sayar), destek kaydı numarası isteğe bağlı `X-Koro-Ticket-Ref`'te. Gerekçe denetim kaydına yazılır ve **ilgili kişiye
 * gösterilir** (güvenlik olayları); bu yüzden başka bir kişinin verisi yazılmaz (formdaki ipucu).
 *
 * **HTTP başlığı yalnız ASCII taşır:** tarayıcı `fetch` Latin-1 dışı karakteri (ş, ğ, ı, İ …) reddeder, Latin-1 içindeki
 * ç/ö/ü de Go'ya bozuk UTF-8 olarak gider. Bu yüzden gerekçe gönderilmeden önce Türkçe harfler ASCII karşılığına
 * çevrilir (ş→s, ğ→g, ı→i, İ→I …), diğer aksanlar atılır, satır sonları boşluk olur; çevrilemeyen karakter (emoji,
 * başka alfabe) kalırsa alan hatası. BE önerisi (ticket): UTF-8 gerekçe için kodlanmış başlık.
 *
 * Başlıklar yalnız bu modülde kurulur (KVKK testi tarar); gerekçe adres çubuğuna, önbelleğe, depoya girmez.
 */
export const ACCESS_REASON_HEADER = 'X-Koro-Access-Reason';
export const TICKET_REF_HEADER = 'X-Koro-Ticket-Ref';

/** Go `authz` `minAccessReason` (03 §6.3: 10–500 karakter); sözleşmede yalnız açıklamada. */
export const ACCESS_REASON_MIN = 10;

const H = AdminListUserDeliveriesHeader.shape;

const TURKISH: Record<string, string> = {
  ç: 'c',
  Ç: 'C',
  ğ: 'g',
  Ğ: 'G',
  ı: 'i',
  İ: 'I',
  ö: 'o',
  Ö: 'O',
  ş: 's',
  Ş: 'S',
  ü: 'u',
  Ü: 'U',
};

const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

/**
 * Serbest metin → başlık değeri: Türkçe harfler ASCII'ye, diğer aksanlar atılır, boşluklar tekleşir. Yazdırılabilir
 * ASCII dışında karakter kalırsa `undefined` (gönderilmez).
 */
export function toHeaderText(text: string): string | undefined {
  const ascii = text
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (c) => TURKISH[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return PRINTABLE_ASCII.test(ascii) ? ascii : undefined;
}

function headerText(contract: z.ZodString, min: number) {
  return z.string().transform((value, ctx): string => {
    const text = toHeaderText(value);
    if (text === undefined) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
      return z.NEVER;
    }
    if (text.length === 0) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.required });
      return z.NEVER;
    }
    const checked = contract.min(min).safeParse(text);
    if (!checked.success) {
      ctx.addIssue({
        code: 'custom',
        message: text.length < min ? FORM_ERROR_KEYS.tooShort : FORM_ERROR_KEYS.tooLong,
      });
      return z.NEVER;
    }
    return text;
  });
}

/**
 * Gerekçe formunun şeması: `reason` zorunlu (`optionalReason`: rolü gerekçesiz okuyabilen kişi için boş bırakılabilir;
 * ör. DPO'nun rıza kayıtları, 03 §5.5), `ticket_ref` isteğe bağlı. Çıktı başlığa yazılacak ASCII metindir.
 */
export function breakGlassSchema({ optionalReason = false }: { optionalReason?: boolean } = {}) {
  const reason = headerText(H['X-Koro-Access-Reason'].unwrap(), ACCESS_REASON_MIN);
  return z.object({
    reason: optionalReason ? blankAsUndefined(reason.optional()) : reason,
    ticket_ref: blankAsUndefined(headerText(H['X-Koro-Ticket-Ref'].unwrap(), 1).optional()),
  });
}

export type BreakGlassAccess = { reason?: string; ticket_ref?: string };

export const EMPTY_BREAK_GLASS = { reason: '', ticket_ref: '' };

/** İsteğin başlıkları (yalnız dolu olanlar). Değerler `breakGlassSchema` çıktısıdır (ASCII). */
export function breakGlassHeaders(access: BreakGlassAccess): Record<string, string> {
  return {
    ...(access.reason ? { [ACCESS_REASON_HEADER]: access.reason } : {}),
    ...(access.ticket_ref ? { [TICKET_REF_HEADER]: access.ticket_ref } : {}),
  };
}
