/**
 * Meta'nın veri silme talebinin açıklama sayfası (WEB-152; BE-226). Hesap sahibi Instagram'dan silme isteyince Go
 * talebi saklar ve Meta'ya `<INGEST_INSTAGRAM_DELETION_URL>?code=<onay kodu>` döner; Meta bu bağlantıyı sahibine gösterir.
 * Kodu soran bir uç yok: sayfa kodu yalnız gösterir. Proxy kodu adres parçasına taşır (`proxy-rules.ts`), sunucu ve
 * loglar görmez. Yalnız Go'nun biçimi (tiresiz UUIDv4) geçer: adrese yazılan başka metin sayfada görünmez.
 * Bağımlılıksız: proxy de içe aktarır.
 */
const DELETION_CODE = /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/;

export function instagramDeletionHash(search: URLSearchParams): string {
  const code = search.get('code') ?? '';
  return DELETION_CODE.test(code) ? `code=${code}` : '';
}

/** Adres parçasındaki onay kodu; biçime uymuyorsa `undefined`. */
export function readDeletionCode(hash: string): string | undefined {
  return instagramDeletionHash(new URLSearchParams(hash.replace(/^#/, ''))).slice(5) || undefined;
}
