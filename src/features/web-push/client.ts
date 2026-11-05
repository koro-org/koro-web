import { registerServiceWorker } from '@/features/pwa/worker';
import {
  deleteMyWebPushSubscription,
  registerMyWebPushSubscription,
} from '@/lib/api/generated/endpoints/notify/notify';
import type { WebPushConfigDTO } from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';

import { decodeVapidKey, sameKey } from './key';
import {
  clearWebPushRecord,
  ownerTag,
  readWebPushRecord,
  type WebPushRecord,
  writeWebPushRecord,
} from './store';

/**
 * Tarayıcı bildirimleri (WEB-058, BE-173 "Web notu"). Akış:
 * - **Açma yalnız kullanıcı eylemiyle** (`enableWebPush`, ayarlardaki düğme): önce izin istemi
 *   (`Notification.requestPermission`, başka bekleme olmadan: Safari kullanıcı eylemini ister), izin verilirse service
 *   worker kaydı + `PushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` + `POST
 *   /me/web-push-subscriptions` (`endpoint` + `keys.p256dh`/`keys.auth`; `expirationTime` gönderilmez); yanıtın kimliği
 *   yerel kayda (`store.ts`). Sayfa açılışında izin istenmez.
 * - **Anahtar döndürülmüşse** (var olan aboneliğin anahtarı Go'nunkinden farklı): `unsubscribe()` + yeniden `subscribe()`.
 * - **Her açılışta yenileme** (`syncWebPush`, oturumlu kabuk): yalnız bu tarayıcıda bu hesapla açılmış bir kayıt varsa
 *   (istek yok, izin istemi yok); izin geri alındıysa Go'daki kayıt silinir; başka hesabın kaydıysa abonelik tarayıcıda
 *   kapatılır, yeni hesaba taşınmaz.
 * - **Kapatma ve çıkış** (`removeWebPush`): önce `DELETE /me/web-push-subscriptions/{id}` (404 ve öteki hatalar sorun
 *   değil), sonra `unsubscribe()`: push servisi artık kabul etmez, Go'nun sonraki gönderimi 404/410 alır ve kaydı siler.
 * - Oturum Go tarafında kapandıysa (şirket kaydı, davet; `useClearSessionState`) yalnız tarayıcıda kapatılır
 *   (`forgetWebPush`).
 * Push uç noktası ve anahtarları istekten başka yere (depo, log, adres) yazılmaz.
 */

/** Tarayıcı web push'u destekliyor mu (güvenli bağlam + service worker + Push API + bildirim). */
export function webPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** Service worker'ın etkinleşmesini en çok bu kadar bekler (kayıt yoksa ya da takılırsa akış durur). */
const READY_TIMEOUT_MS = 10_000;
/** Çıkış bu kadar beklemez: Go'ya `DELETE` + tarayıcıda `unsubscribe()` için üst sınır. */
export const LOGOUT_WEB_PUSH_TIMEOUT_MS = 3_000;

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Var olan kök kaydı (yoksa `undefined`; kayıt yapılmaz). */
async function existingRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!webPushSupported()) return undefined;
  try {
    return await navigator.serviceWorker.getRegistration('/');
  } catch {
    return undefined;
  }
}

/** Etkin service worker'lı kayıt: yoksa kaydedilir (`register`), etkinleşmesi beklenir. */
async function activeRegistration(register: boolean): Promise<ServiceWorkerRegistration> {
  const existing = await existingRegistration();
  if (!existing) {
    if (!register) throw new WebPushUnavailable();
    await registerServiceWorker();
  }
  const ready = await withTimeout(navigator.serviceWorker.ready, READY_TIMEOUT_MS);
  if (!ready) throw new WebPushUnavailable();
  return ready;
}

/** Tarayıcının bu kayıttaki aboneliği (yoksa `null`). */
async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await existingRegistration();
  if (!registration) return null;
  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** Service worker ya da Push API kullanılamıyor (geliştirme derlemesi, kapatma anahtarı, desteklemeyen tarayıcı). */
export class WebPushUnavailable extends Error {
  constructor() {
    super('web push unavailable');
    this.name = 'WebPushUnavailable';
  }
}

/** Go'ya giden gövde: yalnız uç nokta ve iki anahtar (`toJSON().keys`); `expirationTime` yok. */
export function subscriptionBody(subscription: PushSubscription): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} {
  const { keys } = subscription.toJSON();
  if (!keys?.p256dh || !keys.auth) throw new WebPushUnavailable();
  return { endpoint: subscription.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

async function unsubscribeQuietly(subscription: PushSubscription | null): Promise<void> {
  try {
    await subscription?.unsubscribe();
  } catch {
    // Abonelik zaten yok; push servisi Go'nun sonraki gönderiminde 404/410 döner.
  }
}

/**
 * Bu anahtarla abonelik (anahtar döndürüldüyse yenilenir) + Go'ya kayıt + yerel kayıt. Go reddederse (422: tanınmayan
 * push servisi; 503: web push kapalı) tarayıcıdaki abonelik de kapatılır: Go'da kaydı olmayan abonelik kalmaz.
 */
async function subscribeAndRegister(
  registration: ServiceWorkerRegistration,
  key: Uint8Array<ArrayBuffer>,
  owner: string,
): Promise<WebPushRecord> {
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await unsubscribeQuietly(subscription);
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  let id: string;
  try {
    id = okData(
      await registerMyWebPushSubscription(subscriptionBody(subscription)),
    ).web_push_subscription_id;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 422 || error.status === 503)) {
      await unsubscribeQuietly(subscription);
      clearWebPushRecord();
    }
    throw error;
  }
  const record = { id, owner };
  writeWebPushRecord(record);
  return record;
}

export type WebPushState = 'unsupported' | 'denied' | 'off' | 'on';

/** Ayarlar ekranının durumu: bu tarayıcıda bu hesapla, bu anahtarla açık mı. İzin istemez, istek yapmaz. */
export async function webPushState(
  config: WebPushConfigDTO,
  userId: string,
  serviceWorker: boolean,
): Promise<WebPushState> {
  const key = decodeVapidKey(config.vapid_public_key);
  if (!config.enabled || !key || !serviceWorker || !webPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const record = readWebPushRecord();
  if (!record || Notification.permission !== 'granted') return 'off';
  if (record.owner !== (await ownerTag(userId))) return 'off';
  const subscription = await currentSubscription();
  return subscription && sameKey(subscription.options.applicationServerKey, key) ? 'on' : 'off';
}

export type EnableResult = 'on' | 'denied' | 'dismissed';

/**
 * "Aç" düğmesi: izin istemi kullanıcı eyleminin içinde ilk iştir. Reddedilirse ya da kapatılırsa abonelik denenmez.
 * Go'nun hatası (`ApiError`) ve kullanılamayan service worker (`WebPushUnavailable`) çağırana gider.
 */
export async function enableWebPush(
  config: WebPushConfigDTO,
  userId: string,
): Promise<EnableResult> {
  const key = decodeVapidKey(config.vapid_public_key);
  if (!config.enabled || !key || !webPushSupported()) throw new WebPushUnavailable();
  const permission =
    Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission === 'denied') return 'denied';
  if (permission !== 'granted') return 'dismissed';
  const registration = await activeRegistration(true);
  await subscribeAndRegister(registration, key, await ownerTag(userId));
  return 'on';
}

/** Go'daki kaydı sil (yanıt ne olursa olsun devam), sonra tarayıcıda kapat, yerel kaydı sil. */
export async function removeWebPush(): Promise<void> {
  const record = readWebPushRecord();
  if (record) {
    try {
      await deleteMyWebPushSubscription(record.id);
    } catch {
      // 404 (zaten yok) ya da başka hata: abonelik aşağıda tarayıcıda kapanır, Go'nun kaydı sonraki gönderimde düşer.
    }
  }
  await forgetWebPush();
}

/** Yalnız tarayıcıda kapat (oturum zaten kapalı: Go'ya istek yok). */
export async function forgetWebPush(): Promise<void> {
  clearWebPushRecord();
  if (!webPushSupported()) return;
  await unsubscribeQuietly(await currentSubscription());
}

/**
 * Oturumlu açılışta yenileme (Web notu 3): kayıt yoksa hiçbir şey yapılmaz (istek yok). Başka hesabın kaydı → tarayıcıda
 * kapatılır. Service worker kapalı ya da izin geri alınmış → Go'daki kayıt silinir. Web push Go'da kapatılmış → silinir.
 * Aksi hâlde aynı abonelik (gerekirse yeni anahtarla) yeniden `POST` edilir: yeni oturuma bağlanır, son görülme tazelenir.
 */
export async function syncWebPush({
  userId,
  serviceWorker,
  loadConfig,
}: {
  userId: string;
  serviceWorker: boolean;
  loadConfig: () => Promise<WebPushConfigDTO>;
}): Promise<void> {
  const record = readWebPushRecord();
  if (!record) return;
  if (record.owner !== (await ownerTag(userId))) {
    await forgetWebPush();
    return;
  }
  if (!serviceWorker || !webPushSupported() || Notification.permission !== 'granted') {
    await removeWebPush();
    return;
  }
  const config = await loadConfig();
  const key = decodeVapidKey(config.vapid_public_key);
  if (!config.enabled || !key) {
    await removeWebPush();
    return;
  }
  const registration = await activeRegistration(false).catch(() => undefined);
  if (!registration) return;
  await subscribeAndRegister(registration, key, record.owner);
}
