import { vi } from 'vitest';

/**
 * Web push testleri için sahte tarayıcı (WEB-058; jsdom'da Push API, service worker ve bildirim yok): izin durumu,
 * service worker kaydı ve `PushManager` aboneliği. `log` olay sırasını tutar (izin istemi, abone olma, abonelikten
 * çıkma); API istekleri test kendi MSW işleyicisinde aynı diziye ekleyebilir.
 */
export const VAPID_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
/** Başka (döndürülmüş) bir anahtar: aynı uzunlukta, son bayt farklı. */
export const OTHER_VAPID_KEY = `${VAPID_KEY.slice(0, -1)}A`;

export const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/e2e-abonelik';

type Permission = NotificationPermission;

function bytesOf(key: BufferSource | string | null | undefined): ArrayBuffer | null {
  if (!key || typeof key === 'string') return null;
  const view = ArrayBuffer.isView(key)
    ? new Uint8Array(key.buffer, key.byteOffset, key.byteLength)
    : new Uint8Array(key);
  return view.slice().buffer;
}

export function installWebPushBrowser({
  permission = 'default',
  answer = 'granted',
  registered = true,
  subscribedWith,
}: {
  permission?: Permission;
  /** İzin isteminin yanıtı. */
  answer?: Permission;
  registered?: boolean;
  /** Var olan aboneliğin anahtarı (base64url). */
  subscribedWith?: Uint8Array<ArrayBuffer>;
} = {}) {
  const log: string[] = [];
  const state: { subscription: FakeSubscription | null; registered: boolean } = {
    subscription: null,
    registered,
  };

  class FakeSubscription {
    readonly endpoint = ENDPOINT;
    readonly options: { applicationServerKey: ArrayBuffer | null; userVisibleOnly: boolean };
    constructor(key: ArrayBuffer | null) {
      this.options = { applicationServerKey: key, userVisibleOnly: true };
    }
    toJSON() {
      return {
        endpoint: this.endpoint,
        expirationTime: null,
        keys: { p256dh: 'p256dh-anahtari', auth: 'auth-sirri' },
      };
    }
    unsubscribe = vi.fn(async () => {
      log.push('unsubscribe');
      if (state.subscription === this) state.subscription = null;
      return true;
    });
  }

  if (subscribedWith) state.subscription = new FakeSubscription(bytesOf(subscribedWith));

  const pushManager = {
    getSubscription: vi.fn(async () => state.subscription),
    subscribe: vi.fn(async (options: PushSubscriptionOptionsInit) => {
      log.push('subscribe');
      state.subscription = new FakeSubscription(bytesOf(options.applicationServerKey));
      return state.subscription;
    }),
  };
  const registration = { pushManager };
  const container = {
    getRegistration: vi.fn(async () => (state.registered ? registration : undefined)),
    register: vi.fn(async () => {
      log.push('register');
      state.registered = true;
      return registration;
    }),
    ready: Promise.resolve(registration),
  };
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      log.push('requestPermission');
      notification.permission = answer;
      return answer;
    }),
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(window, 'PushManager', {
    value: function PushManager() {},
    configurable: true,
  });
  Object.defineProperty(window, 'Notification', { value: notification, configurable: true });
  vi.stubGlobal('Notification', notification);
  return { log, state, pushManager, container, notification };
}

export function uninstallWebPushBrowser(): void {
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(window, 'isSecureContext');
  Reflect.deleteProperty(window, 'PushManager');
  Reflect.deleteProperty(window, 'Notification');
  vi.unstubAllGlobals();
}
