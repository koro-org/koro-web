import { z } from 'zod';

/**
 * IBAN ön denetimi (WEB-012; saf, birim testli). Yalnız **biçim** denetimidir: kullanıcı yanlış yazdıysa istek
 * gitmeden söylenir (reauth hız sınıfı boşa harcanmasın). Asıl doğrulama Go'dadır (422 `parties.iban_invalid`),
 * hesabın gerçekten alacaklıya ait olduğunu finans ekibi dört gözle onaylar (03 §6.1).
 *
 * Gizlilik: tam IBAN yalnız formun girdisinde ve o isteğin gövdesinde bulunur. Bu modül değeri saklamaz, loglamaz,
 * URL'ye koymaz; gösterimde her zaman Go'nun maskeli değeri (`iban_masked`) kullanılır.
 */
const TR_IBAN = /^TR\d{24}$/;

/** Boşluk ve tireleri atar, büyük harfe çevirir (`tr33 0006 1005…` → `TR330006100…`). */
export function compactIban(raw: string): string {
  return raw.replace(/[\s -]/g, '').toUpperCase();
}

/** ISO 13616 mod-97 denetimi (sayı parça parça işlenir; büyük sayı yok). */
function mod97(iban: string): number {
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    // Harf → 10..35 (A=10), rakam olduğu gibi.
    const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder;
}

/** Türk IBAN'ı biçimi: `TR` + 24 rakam ve geçerli denetim basamakları (girdi `compactIban` ile sadeleşmiş olmalı). */
export function isValidTrIban(compact: string): boolean {
  return TR_IBAN.test(compact) && mod97(compact) === 1;
}

/**
 * Go'nun maskesiyle aynı gösterim (`internal/platform/iban.Mask`; `TR12 **** **** **** **** 1234 56`): ilk 4 ve son 6
 * karakter, arası yıldız, 4'lü gruplar. Go bazı yönetim DTO'larında maskesiz alan döndürür (gönderen/iade IBAN'ı,
 * tahsilat hesabı, hakediş dondurması); finans görünüm modeli (WEB-017) tam değeri bununla maskeleyip düşürür, tam IBAN
 * HTML'e, RSC yüküne ve istemci bileşenine girmez. Biçim dışı değer tamamen gizlenir (`****`).
 */
const IBAN_LENGTH = 26;

export function maskIban(raw: string): string {
  const iban = compactIban(raw);
  if (iban.length !== IBAN_LENGTH || !iban.startsWith('TR')) return '****';
  const masked = `${iban.slice(0, 4)}${'*'.repeat(IBAN_LENGTH - 10)}${iban.slice(-6)}`;
  return masked.replace(/(.{4})(?=.)/g, '$1 ');
}

/** Biçim dışı IBAN iletisi (çeviri anahtarı). */
export const IBAN_INVALID_KEY = 'payees.form.ibanInvalid';

/**
 * IBAN girdisinin Zod şeması, ucun sözleşme kuralından (`…Body.shape.iban` / `target_iban` …): sadeleştirir
 * (`compactIban`) ve `TR` + mod-97 ön denetimi yapar; asıl denetim Go'da (422 `parties.iban_invalid`). Değer yalnız
 * formun girdisinde ve o isteğin gövdesindedir.
 */
export function trIbanSchema(contract: z.ZodString) {
  return contract.transform((raw, ctx): string => {
    const iban = compactIban(raw);
    if (!isValidTrIban(iban)) {
      ctx.addIssue({ code: 'custom', message: IBAN_INVALID_KEY });
      return z.NEVER;
    }
    return iban;
  });
}
