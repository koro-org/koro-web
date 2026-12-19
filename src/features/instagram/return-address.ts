/**
 * Instagram onayından dönüş adresi (WEB-152; BE-226). Go'nun `INGEST_INSTAGRAM_REDIRECT_URL`'i tek sabit adrestir:
 * `https://<site>/instagram-baglantisi`. Instagram tarayıcıyı oraya `?code=…&state=…` (onay) ya da `?error=…` (ret) ile
 * gönderir. `code` hesabın okuma iznine çevrilir, bu yüzden yalnız `completeClubInstagramConnection` gövdesinde gider:
 *
 * 1. Proxy sorguyu ilk istekte adresin **parçasına** taşır (`instagramReturnHash`, 303, `no-store`). Sayfa hiçbir zaman
 *    sorguyla çizilmez: sunucu çıktısına, Next yönlendiricisinin isteklerine, `Referer`'a girmez (e-posta
 *    bağlantılarının `#token=` kalıbı).
 * 2. Sayfa parçayı bir kez okur ve istekten önce adresten siler (`takeInstagramReturn`).
 *
 * Bağımlılıksız: proxy de içe aktarır (`proxy-rules.ts`).
 */
const RETURN_PARAMS = ['code', 'state', 'error'] as const;

/** Instagram'ın parametreleri → adres parçası; tanınmayan parametre atılır, hiçbiri yoksa `''`. */
export function instagramReturnHash(search: URLSearchParams): string {
  const hash = new URLSearchParams();
  for (const name of RETURN_PARAMS) {
    const value = search.get(name);
    if (value) hash.set(name, value);
  }
  return hash.toString();
}

export type InstagramReturn =
  | { kind: 'granted'; code: string; state: string }
  /** `denied`: hesap sahibi onay vermedi; değilse Instagram kendi nedeniyle geri çevirdi. */
  | { kind: 'refused'; denied: boolean };

export function parseInstagramReturn(hash: string): InstagramReturn | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const error = params.get('error');
  if (error) return { kind: 'refused', denied: error === 'access_denied' };
  const code = params.get('code');
  const state = params.get('state');
  return code && state ? { kind: 'granted', code, state } : undefined;
}

/**
 * Dönüşü okur ve adresten siler (sayfa yenilenmez): ikinci okuma, sayfa yenileme ve geri tuşu kodu bulamaz. İlk silme
 * Next'in geçmiş durumunu korur ve hemen etkilidir; ikincisi yönlendirici kurulduktan sonra onun tuttuğu adresi de
 * temizler (yoksa yönlendirici sonraki çizimde parçayı geri yazabilir).
 */
export function takeInstagramReturn(): InstagramReturn | undefined {
  const { hash, pathname } = window.location;
  if (!hash) return undefined;
  window.history.replaceState(window.history.state, '', pathname);
  setTimeout(() => {
    if (window.location.pathname === pathname) window.history.replaceState(null, '', pathname);
  }, 0);
  return parseInstagramReturn(hash);
}
