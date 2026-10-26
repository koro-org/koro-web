/**
 * Şirketin keşif takma adının biçimi (Go `discovery.ValidAnonID`: 16 karakter, base32 küçük harf `a-z2-7`). Yol
 * parametresi API'ye gitmeden denetlenir: biçim dışı değer için istek yapılmaz (404).
 */
const ANON_ID = /^[a-z2-7]{16}$/;

export function isAnonId(value: string): boolean {
  return ANON_ID.test(value);
}
