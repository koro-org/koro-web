/**
 * Oturum cookie'si (backend ADR-0006): Go'nun `Set-Cookie` ile verdiği opak token, `__Host-` önekli,
 * HttpOnly, Secure, SameSite=Lax. Next bu değeri **okumaz, çözmez, doğrulamaz**; yalnızca
 * - `proxy.ts`'te varlığına bakarak iyimser yönlendirme yapar,
 * - `lib/api/server.ts`'te Go'ya iletir; 401'den sonra çerez değişti mi diye kısa izini alır (`sessionCookieTrace`).
 * Gerçek kimlik/yetki kontrolü her istekte Go'dadır.
 * Ad, sözleşmedeki `components.securitySchemes.sessionCookie.name` ile aynı olmalı (test denetler).
 */
export const SESSION_COOKIE = '__Host-koro_session';

/**
 * Ham `Cookie` başlığından yalnız oturum cookie'sini çıkarır (diğer cookie'ler Go'ya taşınmaz).
 * Değer olduğu gibi döner; kod çözme yapılmaz (token base64url, Go ham değeri bekler).
 */
export function readSessionCookie(cookieHeader: string | null | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    // RFC 6265 cookie-octet dışı karakter (boşluk, tırnak, virgül, noktalı virgül, ters bölü, kontrol) → yok say.
    if (!value || !/^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]+$/.test(value)) return undefined;
    return value;
  }
  return undefined;
}
