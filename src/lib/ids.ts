/**
 * Go kimlikleri (UUID, küçük harf). Yol parametresi API'ye gitmeden önce biçim olarak denetlenir: biçim dışı değer
 * için istek yapılmaz (sayfa 404), Orval'ın yol yardımcıları değeri kodlamadığı için de yol enjeksiyonu kapanır.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const UUID_LENGTH = 36;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}
