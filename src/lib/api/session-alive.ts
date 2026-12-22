/**
 * Tarayıcıda oturum denetimi (WEB-208): 401 her zaman "oturum kapandı" demek değildir. İkinci adım değişince Go aynı
 * oturuma yeni çerez verir; o sırada eski çerezle yola çıkmış istek bir kez 401 alır (canlı bağlantı 4401 ile kapanır).
 * `sessionAlive` güncel çerezle `getMe`'yi bir kez sorar. Aynı anda düşen istekler tek denetimi paylaşır. Go hata
 * verirse ya da ulaşılamazsa oturum açık sayılmaz: çağıran ilk 401'i olduğu gibi gösterir.
 */

/** `getGetMeUrl()`; üretilen kimlik modülü her sayfanın paketine girmesin diye yol burada (test eşitliğini denetler). */
export const SESSION_PROBE_PATH = '/api/v1/me';

/** Denetimden önce bekleme: yeni çerezi taşıyan yanıt, 401'in hemen ardından gelebilir. */
export const SESSION_SETTLE_MS = 250;

let inFlight: Promise<boolean> | undefined;

async function probe(): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, SESSION_SETTLE_MS));
  try {
    const response = await fetch(SESSION_PROBE_PATH, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json, application/problem+json', 'X-Koro-Client': 'web' },
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function sessionAlive(): Promise<boolean> {
  inFlight ??= probe().finally(() => {
    inFlight = undefined;
  });
  return inFlight;
}
