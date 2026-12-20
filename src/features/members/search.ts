/**
 * Üye listesinde ada göre arama (WEB-177 → WEB-190; saf). Arama Go'da yapılır (`queryOrgMembers`, BE-285: ad gövdede,
 * adrese ve istek dizgisine girmez; her kelime ad soyadda geçmeli). Burada yalnız Go'nun `q` kuralının istemci
 * karşılığı var: boşluklar tekleşir, en çok `MEMBER_SEARCH_MAX` karakter, katlanmış kelimeler (Türkçe küçük harf,
 * `ı → i`, aksan ve biçim karakteri yok) toplamda en az `MEMBER_SEARCH_MIN` karakter. Kural tutmuyorsa istek atılmaz.
 */
export const MEMBER_SEARCH_MIN = 2;
export const MEMBER_SEARCH_MAX = 100;

export function foldName(value: string): string {
  return value
    .toLocaleLowerCase('tr')
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .replace(/ı/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();
}

export type MemberSearchInput =
  /** Boş kutu: liste olduğu gibi. */
  | { kind: 'none' }
  /** Tek harf: istek atılmaz, "en az 2 harf" ipucu. */
  | { kind: 'short' }
  | { kind: 'query'; q: string };

export function memberSearchInput(value: string): MemberSearchInput {
  const q = Array.from(value.replace(/\s+/g, ' ').trim())
    .slice(0, MEMBER_SEARCH_MAX)
    .join('')
    .trim();
  const letters = foldName(q).replace(/ /g, '').length;
  if (letters === 0) return { kind: 'none' };
  if (letters < MEMBER_SEARCH_MIN) return { kind: 'short' };
  return { kind: 'query', q };
}
