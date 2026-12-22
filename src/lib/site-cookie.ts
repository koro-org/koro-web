/**
 * Web'in tarayıcıda yazdığı çerezlerin adı ve satırı (WEB-223). Saf: tarayıcıya yalnız çerezin kendi
 * dosyası yazar (`features/security/secrets.test.ts`).
 * - HTTPS'te ad önekli ve `Secure`: yolu `/` olan `__Host-`, yolu dar olan `__Secure-` (`__Host-` yalnız `Path=/` ister).
 * - HTTP'de (yerel geliştirme, uçtan uca testler) öneksiz ad, `Secure` yok: Safari `http://localhost`'ta `Secure` çerezi
 *   saklamaz, tercih kaybolurdu.
 * - Öneksiz ad HTTPS'te yalnız eski sürümün yazdığını okumak içindir: önekli değer varsa o geçerlidir, her yazma eskisini
 *   siler.
 */
export type SiteCookie = { readonly name: string; readonly plain: string };

export const hostCookie = (plain: string): SiteCookie => ({ name: `__Host-${plain}`, plain });
export const secureCookie = (plain: string): SiteCookie => ({ name: `__Secure-${plain}`, plain });

type Header = string | null | undefined;

/** `header`'daki (`a=1; b=2`) `name` adlı çerezlerin değerleri. */
function values(header: Header, name: string): string[] {
  return (header ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`))
    .map((part) => part.slice(name.length + 1));
}

/** Kabul edilen ilk değer: önce önekli ad, yoksa öneksiz ad. */
export function readSiteCookie<T extends string>(
  header: Header,
  { name, plain }: SiteCookie,
  accepts: (value: string) => value is T,
): T | undefined {
  return [...values(header, name), ...values(header, plain)].find(accepts);
}

/** HTTPS'te yeni ada taşınacak eski çerez var mı. */
export function hasPlainCookie(header: Header, { plain }: SiteCookie): boolean {
  return values(header, plain).length > 0;
}

/** Yazılacak satırlar; `value` yoksa çerez silinir. HTTPS'te öneksiz eski çerez her durumda silinir. */
export function siteCookieLines(
  { name, plain }: SiteCookie,
  value: string | undefined,
  { secure, maxAge, path = '/' }: { secure: boolean; maxAge: number; path?: string },
): string[] {
  const line = (key: string, content: string | undefined) =>
    `${key}=${content ?? ''}; Max-Age=${content === undefined ? 0 : maxAge}; Path=${path}; SameSite=Lax${secure ? '; Secure' : ''}`;
  return secure ? [line(name, value), line(plain, undefined)] : [line(plain, value)];
}
