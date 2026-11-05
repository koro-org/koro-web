import { isUuid } from '@/lib/ids';

/**
 * Bu tarayıcının web push kaydı (WEB-058; tarayıcı deposu yasağının adlandırılmış ikinci istisnası,
 * `features/security/secrets.test.ts`). `localStorage`'da tek anahtar, şeması sabit (`store.test.ts`):
 * - `id`: Go'nun `web_push_subscription_id`'si (abonelikten çıkma ve çıkışta `DELETE` için; Web notu 3–4),
 * - `owner`: aboneliği açan hesabın kimliğinin özeti (SHA-256'nın ilk 32 onaltılık hanesi; kimliğin kendisi yazılmaz).
 *   Oturum süresi dolup aynı tarayıcıda başka hesap girerse eşleşmez: abonelik yeni hesaba taşınmaz, tarayıcıda
 *   kapatılır (`syncWebPush`).
 * Push uç noktası ve anahtarları depoya yazılmaz (tarayıcı kendisi tutar). Depo kapalıysa (gizli pencere, kota,
 * engelli site verisi) her erişim sessizce boşa düşer: web push yine açılır, yalnız sonraki açılışta yenilenmez.
 */
export const WEB_PUSH_STORAGE_KEY = 'koro.webPush.v1';

export type WebPushRecord = { id: string; owner: string };

const OWNER = /^[0-9a-f]{32}$/;

function storage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readWebPushRecord(): WebPushRecord | undefined {
  try {
    const raw = storage()?.getItem(WEB_PUSH_STORAGE_KEY);
    if (!raw) return undefined;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return undefined;
    const { id, owner } = value as Record<string, unknown>;
    return typeof id === 'string' && isUuid(id) && typeof owner === 'string' && OWNER.test(owner)
      ? { id, owner }
      : undefined;
  } catch {
    return undefined;
  }
}

export function writeWebPushRecord(record: WebPushRecord): void {
  try {
    storage()?.setItem(
      WEB_PUSH_STORAGE_KEY,
      JSON.stringify({ id: record.id, owner: record.owner }),
    );
  } catch {
    // Depo yok ya da dolu: kayıt tutulmaz (sonraki açılışta yenileme yapılmaz).
  }
}

export function clearWebPushRecord(): void {
  try {
    storage()?.removeItem(WEB_PUSH_STORAGE_KEY);
  } catch {
    // Depo yok: silinecek bir şey de yok.
  }
}

/** Hesap kimliği → kayıttaki sahip özeti (kimlik depoya düz yazılmaz). */
export async function ownerTag(userId: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`koro.webPush:${userId}`),
  );
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
