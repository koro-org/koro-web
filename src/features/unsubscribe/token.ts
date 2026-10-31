import { getUnsubscribeLinkPathTokenRegExp } from '@/lib/api/generated/zod/consent/consent.zod';

/**
 * Abonelikten çıkma belirtecinin biçimi (WEB-037; BE-153 → WEB-041): sözleşmenin yol deseni, Orval'ın ürettiği
 * düzenli ifade (elle kural kopyası yok). Go BE-153'ten beri 43 karakterlik opak base64url belirteç basar; BE-062'nin
 * imzalı belirteçleri (80–200 karakter) süreleri dolana dek kabul edilir (T-395 sonrası desen yalnız `{43}` olur ve
 * `npm run api:sync` ile buraya kendiliğinden gelir). Biçim dışı değer Go'ya gitmez: Orval'ın yol yardımcıları değeri
 * kodlamaz, `/`, `..`, `%` ile yol enjeksiyonu böyle kapanır. Geçerliliğe (kayıt, süre, imza) yalnız Go karar verir.
 *
 * `link.ts`'ten ayrı dosyadır: `link.ts`'i `next.config` ve proxy de içe aktarır, üretilen Zod modülü oraya girmez.
 */
const TOKEN = getUnsubscribeLinkPathTokenRegExp;

export function isUnsubscribeToken(value: string): boolean {
  return TOKEN.test(value);
}
