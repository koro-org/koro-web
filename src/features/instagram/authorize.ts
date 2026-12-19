/**
 * Go'nun verdiği Instagram onay adresi yalnız https ise açılır; geliştirme ve uçtan uca testte Go'nun sahte
 * sağlayıcısı bu sitenin dönüş adresini verir (aynı origin). Başka şema (`javascript:`) ya da bozuk adres açılmaz.
 */
export function authorizeHref(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.origin !== window.location.origin) {
    throw new Error('instagram: onay adresi https değil');
  }
  return url.href;
}
