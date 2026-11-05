/**
 * VAPID genel anahtarı (BE-173 `WebPushConfigDTO.vapid_public_key`): base64url, sıkıştırılmamış P-256 noktası (65 bayt,
 * `0x04` ile başlar). `PushManager.subscribe` `applicationServerKey` olarak bayt dizisi alır; var olan aboneliğin
 * anahtarı (`options.applicationServerKey`) bununla karşılaştırılır: farklıysa anahtar döndürülmüştür, abonelik
 * yenilenir (Web notu 2).
 */
const P256_POINT_LENGTH = 65;

/** base64url → bayt; biçim dışı ya da P-256 noktası olmayan değer `undefined` (abonelik denenmez). */
export function decodeVapidKey(value: string | undefined): Uint8Array<ArrayBuffer> | undefined {
  if (!value || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return undefined;
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  let binary: string;
  try {
    binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  } catch {
    return undefined;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.length === P256_POINT_LENGTH && bytes[0] === 0x04 ? bytes : undefined;
}

/** Aboneliğin anahtarı bu anahtar mı (bayt bayt). Anahtarı bilinmeyen abonelik eşleşmez (yenilenir). */
export function sameKey(current: ArrayBuffer | null | undefined, key: Uint8Array): boolean {
  if (!current || current.byteLength !== key.length) return false;
  const bytes = new Uint8Array(current);
  return bytes.every((b, i) => b === key[i]);
}
