// @vitest-environment jsdom
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDeleteMyWebPushSubscriptionMockHandler,
  getRegisterMyWebPushSubscriptionMockHandler,
} from '@/lib/api/generated/endpoints/notify/notify.msw';
import { ApiError } from '@/lib/api/http';
import { problem, server } from '@/test/msw';
import {
  ENDPOINT,
  installWebPushBrowser,
  OTHER_VAPID_KEY,
  uninstallWebPushBrowser,
  VAPID_KEY,
} from '@/test/web-push';

import {
  enableWebPush,
  forgetWebPush,
  removeWebPush,
  syncWebPush,
  webPushState,
  WebPushUnavailable,
} from './client';
import { decodeVapidKey, sameKey } from './key';
import { ownerTag, readWebPushRecord, WEB_PUSH_STORAGE_KEY, writeWebPushRecord } from './store';

const USER = '0190a000-0000-7000-8000-0000000000a1';
const OTHER_USER = '0190a000-0000-7000-8000-0000000000a2';
const SUB_ID = '0190a000-0000-7000-8000-0000000000b1';
const config = { enabled: true, vapid_public_key: VAPID_KEY };

/** POST/DELETE isteklerini `log`'a yazan işleyiciler; POST gövdeleri `bodies`'de. */
function api(log: string[], id = SUB_ID) {
  const bodies: unknown[] = [];
  server.use(
    getRegisterMyWebPushSubscriptionMockHandler(async ({ request }) => {
      log.push('POST');
      bodies.push(await request.json());
      return { web_push_subscription_id: id };
    }),
    getDeleteMyWebPushSubscriptionMockHandler(({ params }) => {
      log.push(`DELETE ${String(params.webPushSubscriptionId)}`);
    }),
  );
  return bodies;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  uninstallWebPushBrowser();
  window.localStorage.clear();
});

describe('anahtar', () => {
  it('base64url P-256 noktası çözülür; başka biçim reddedilir', () => {
    const key = decodeVapidKey(VAPID_KEY)!;
    expect(key).toHaveLength(65);
    expect(key[0]).toBe(4);
    expect(decodeVapidKey('')).toBeUndefined();
    expect(decodeVapidKey('kısa')).toBeUndefined();
    expect(decodeVapidKey('AAAA')).toBeUndefined();
    expect(decodeVapidKey(undefined)).toBeUndefined();
    expect(sameKey(key.slice().buffer, key)).toBe(true);
    expect(sameKey(decodeVapidKey(OTHER_VAPID_KEY)!.buffer, key)).toBe(false);
    expect(sameKey(null, key)).toBe(false);
  });
});

describe('enableWebPush', () => {
  it('izin → abonelik (userVisibleOnly + anahtar) → POST (yalnız endpoint + iki anahtar) → yerel kayıt', async () => {
    const browser = installWebPushBrowser();
    const bodies = api(browser.log);
    expect(await enableWebPush(config, USER)).toBe('on');
    expect(browser.log).toEqual(['requestPermission', 'subscribe', 'POST']);
    const options = browser.pushManager.subscribe.mock.calls[0]![0];
    expect(options.userVisibleOnly).toBe(true);
    expect(options.applicationServerKey).toEqual(decodeVapidKey(VAPID_KEY));
    expect(bodies).toEqual([
      { endpoint: ENDPOINT, keys: { p256dh: 'p256dh-anahtari', auth: 'auth-sirri' } },
    ]);
    expect(readWebPushRecord()).toEqual({ id: SUB_ID, owner: await ownerTag(USER) });
    expect(window.localStorage.getItem(WEB_PUSH_STORAGE_KEY)).not.toContain(USER);
    expect(await webPushState(config, USER, true)).toBe('on');
    expect(await webPushState(config, OTHER_USER, true)).toBe('off');
  });

  it('izin reddi ya da kapatma: abonelik ve istek yok', async () => {
    const denied = installWebPushBrowser({ answer: 'denied' });
    api(denied.log);
    expect(await enableWebPush(config, USER)).toBe('denied');
    expect(denied.log).toEqual(['requestPermission']);
    expect(await webPushState(config, USER, true)).toBe('denied');
    uninstallWebPushBrowser();

    const dismissed = installWebPushBrowser({ answer: 'default' });
    api(dismissed.log);
    expect(await enableWebPush(config, USER)).toBe('dismissed');
    expect(dismissed.log).toEqual(['requestPermission']);
    expect(readWebPushRecord()).toBeUndefined();
  });

  it('izin zaten verilmişse yeniden sorulmaz; service worker kayıtlı değilse kaydedilir', async () => {
    const browser = installWebPushBrowser({ permission: 'granted', registered: false });
    api(browser.log);
    expect(await enableWebPush(config, USER)).toBe('on');
    expect(browser.log).toEqual(['register', 'subscribe', 'POST']);
  });

  it('anahtar döndürülmüşse eski abonelik kapatılır, yenisi açılır', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(OTHER_VAPID_KEY),
    });
    api(browser.log);
    expect(await webPushState(config, USER, true)).toBe('off');
    await enableWebPush(config, USER);
    expect(browser.log).toEqual(['unsubscribe', 'subscribe', 'POST']);
  });

  it('aynı anahtarlı abonelik yeniden kullanılır', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    api(browser.log);
    await enableWebPush(config, USER);
    expect(browser.log).toEqual(['POST']);
  });

  it('Go reddederse (422) tarayıcıdaki abonelik de kapatılır, kayıt tutulmaz', async () => {
    const browser = installWebPushBrowser({ permission: 'granted' });
    server.use(
      problem('post', '/api/v1/me/web-push-subscriptions', { code: 'validation', status: 422 }),
    );
    await expect(enableWebPush(config, USER)).rejects.toBeInstanceOf(ApiError);
    expect(browser.log).toEqual(['subscribe', 'unsubscribe']);
    expect(readWebPushRecord()).toBeUndefined();
  });

  it('kapalı ya da anahtarsız yapılandırmada, desteklemeyen tarayıcıda izin istenmez', async () => {
    await expect(enableWebPush(config, USER)).rejects.toBeInstanceOf(WebPushUnavailable);
    const browser = installWebPushBrowser();
    await expect(enableWebPush({ enabled: false }, USER)).rejects.toBeInstanceOf(
      WebPushUnavailable,
    );
    await expect(
      enableWebPush({ enabled: true, vapid_public_key: 'bozuk' }, USER),
    ).rejects.toBeInstanceOf(WebPushUnavailable);
    expect(browser.log).toEqual([]);
    expect(await webPushState(config, USER, false)).toBe('unsupported');
  });
});

describe('removeWebPush / forgetWebPush', () => {
  it('önce Go’daki kayıt silinir, sonra tarayıcıda kapatılır', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    api(browser.log);
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    await removeWebPush();
    expect(browser.log).toEqual([`DELETE ${SUB_ID}`, 'unsubscribe']);
    expect(readWebPushRecord()).toBeUndefined();
  });

  it('Go 404 ya da ağ hatası verse de tarayıcıda kapatılır', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    server.use(
      problem('delete', `/api/v1/me/web-push-subscriptions/${SUB_ID}`, {
        code: 'notify.web_push_subscription_not_found',
        status: 404,
      }),
    );
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    await removeWebPush();
    expect(browser.log).toEqual(['unsubscribe']);

    server.use(http.delete('*/api/v1/me/web-push-subscriptions/:id', () => HttpResponse.error()));
    browser.state.subscription = null;
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    await expect(removeWebPush()).resolves.toBeUndefined();
    expect(readWebPushRecord()).toBeUndefined();
  });

  it('forgetWebPush Go’ya istek yapmaz', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    api(browser.log);
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    await forgetWebPush();
    expect(browser.log).toEqual(['unsubscribe']);
    expect(readWebPushRecord()).toBeUndefined();
  });
});

describe('syncWebPush', () => {
  const loadConfig = vi.fn(async () => config);
  beforeEach(() => loadConfig.mockClear());

  it('kayıt yoksa hiçbir şey yapılmaz (istek yok, izin istemi yok)', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    api(browser.log);
    await syncWebPush({ userId: USER, serviceWorker: true, loadConfig });
    expect(browser.log).toEqual([]);
    expect(loadConfig).not.toHaveBeenCalled();
  });

  it('aynı hesap: abonelik yeniden POST edilir (yeni oturuma bağlanır)', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    const bodies = api(browser.log);
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    await syncWebPush({ userId: USER, serviceWorker: true, loadConfig });
    expect(browser.log).toEqual(['POST']);
    expect(bodies).toHaveLength(1);
    expect(readWebPushRecord()?.id).toBe(SUB_ID);
  });

  it('başka hesabın kaydı: yeni hesaba taşınmaz, tarayıcıda kapatılır', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    api(browser.log);
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(OTHER_USER) });
    await syncWebPush({ userId: USER, serviceWorker: true, loadConfig });
    expect(browser.log).toEqual(['unsubscribe']);
    expect(readWebPushRecord()).toBeUndefined();
  });

  it('izin geri alındıysa, service worker kapalıysa ya da Go kapattıysa kayıt silinir', async () => {
    for (const [options, serviceWorker, cfg] of [
      [{ permission: 'denied' as const }, true, config],
      [{ permission: 'granted' as const }, false, config],
      [{ permission: 'granted' as const }, true, { enabled: false }],
    ] as const) {
      const browser = installWebPushBrowser(options);
      api(browser.log);
      writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
      await syncWebPush({ userId: USER, serviceWorker, loadConfig: async () => cfg });
      expect(browser.log).toEqual([`DELETE ${SUB_ID}`]);
      expect(readWebPushRecord()).toBeUndefined();
      uninstallWebPushBrowser();
    }
  });
});

describe('depo', () => {
  it('bozuk ya da şema dışı kayıt yok sayılır; depo hatası sessiz', async () => {
    window.localStorage.setItem(WEB_PUSH_STORAGE_KEY, '{bozuk');
    expect(readWebPushRecord()).toBeUndefined();
    window.localStorage.setItem(WEB_PUSH_STORAGE_KEY, JSON.stringify({ id: 'x', owner: 'y' }));
    expect(readWebPushRecord()).toBeUndefined();
    const owner = await ownerTag(USER);
    expect(owner).toMatch(/^[0-9a-f]{32}$/);
    writeWebPushRecord({ id: SUB_ID, owner });
    expect(JSON.parse(window.localStorage.getItem(WEB_PUSH_STORAGE_KEY)!)).toEqual({
      id: SUB_ID,
      owner,
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(() => writeWebPushRecord({ id: SUB_ID, owner })).not.toThrow();
    setItem.mockRestore();
  });
});
