import { runInNewContext } from 'node:vm';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { offlinePath, PRECACHE_PATHS } from './files';
import {
  buildServiceWorker,
  CACHE_PREFIX,
  type ServiceWorkerConfig,
  shellVersion,
} from './sw-source';

/**
 * Service worker'ın gerçek kaynağı (`buildServiceWorker` çıktısı) `node:vm`'de, sahte `self`/`caches`/`fetch` ile
 * çalıştırılır: tarayıcıya giden metnin davranışı sınanır (tarayıcıda kayıt + çevrimdışı: `e2e/pwa.spec.ts`).
 */
const ORIGIN = 'https://koro.test';

const config: ServiceWorkerConfig = {
  version: 'v1',
  precache: PRECACHE_PATHS,
  offline: { tr: offlinePath('tr'), en: offlinePath('en') },
  defaultLocale: 'tr',
};

type Listener = (event: unknown) => void;

class FakeCache {
  readonly entries = new Map<string, Response>();
  constructor(private readonly fetcher: (r: Request) => Promise<Response>) {}
  async addAll(requests: Request[]) {
    for (const request of requests) {
      this.entries.set(new URL(request.url).pathname, await this.fetcher(request));
    }
  }
  async match(path: string) {
    return this.entries.get(path)?.clone();
  }
}

function setup(overrides: Partial<ServiceWorkerConfig> = {}) {
  const listeners = new Map<string, Listener>();
  const stores = new Map<string, FakeCache>();
  const network = vi.fn(async (request: Request | { url: string }) => {
    const path = new URL(request.url).pathname;
    return new Response(`ağ:${path}`, { status: 200 });
  });
  const caches = {
    open: vi.fn(async (name: string) => {
      if (!stores.has(name)) stores.set(name, new FakeCache(network as never));
      return stores.get(name)!;
    }),
    keys: vi.fn(async () => [...stores.keys()]),
    delete: vi.fn(async (name: string) => stores.delete(name)),
  };
  const self = {
    location: new URL('/sw.js', ORIGIN),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
    registration: {},
  };
  /** Tarayıcıda göreli adres service worker'ın konumuna göre çözülür. */
  class SwRequest extends Request {
    constructor(input: string, init?: RequestInit) {
      super(new URL(input, ORIGIN), init);
    }
  }
  const source = buildServiceWorker({ ...config, ...overrides });
  runInNewContext(source, { self, caches, fetch: network, Request: SwRequest, Response, URL });

  async function lifecycle(type: 'install' | 'activate') {
    const pending: Promise<unknown>[] = [];
    listeners.get(type)!({ waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  }

  /** `fetch` olayı: işlenirse yanıt, işlenmezse `undefined` (tarayıcı isteği kendisi yapar). */
  async function dispatch(request: { url: string; method?: string; mode?: string }) {
    let response: Promise<Response> | undefined;
    listeners.get('fetch')!({
      request: { method: 'GET', mode: 'cors', ...request },
      respondWith: (p: Promise<Response>) => {
        response = p;
      },
    });
    return response ? await response : undefined;
  }

  return { listeners, stores, network, caches, self, lifecycle, dispatch, source };
}

describe('service worker', () => {
  let sw: ReturnType<typeof setup>;
  beforeEach(async () => {
    sw = setup();
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    sw.network.mockClear();
  });

  it('kurulum: yalnız kabuk listesi, çerezsiz ve HTTP önbelleğini atlayarak; hemen etkinleşir', async () => {
    const fresh = setup();
    await fresh.lifecycle('install');
    const requests = fresh.network.mock.calls.map(([r]) => r as Request);
    expect(requests.map((r) => new URL(r.url).pathname)).toEqual([...PRECACHE_PATHS]);
    for (const r of requests) {
      expect(r.credentials).toBe('omit');
      expect(r.cache).toBe('reload');
    }
    expect([...fresh.stores.keys()]).toEqual([`${CACHE_PREFIX}v1`]);
    expect(fresh.self.skipWaiting).toHaveBeenCalled();
  });

  it('kabuk listesinde HTML sayfası, /api ve /_next yolu yok', () => {
    for (const path of PRECACHE_PATHS) {
      expect(path).toMatch(/^\/pwa\/[\w.-]+\.(png|webmanifest|html)$/);
      expect(path).not.toMatch(/^\/(api|_next)\//);
    }
  });

  it('etkinleşme: eski koro-shell önbelleklerini siler, başkalarına dokunmaz, sayfaları üstlenir', async () => {
    const next = setup({ version: 'v2' });
    // Önceki sürümün ve başka bir uygulamanın önbelleği aynı depoda.
    await next.caches.open(`${CACHE_PREFIX}v1`);
    await next.caches.open('baska-onbellek');
    await next.lifecycle('install');
    await next.lifecycle('activate');
    expect([...next.stores.keys()].sort()).toEqual(['baska-onbellek', `${CACHE_PREFIX}v2`]);
    expect(next.self.clients.claim).toHaveBeenCalled();
  });

  it('gezinme: ağdan gelir ve önbelleğe yazılmaz', async () => {
    const res = await sw.dispatch({ url: `${ORIGIN}/panel`, mode: 'navigate' });
    expect(await res!.text()).toBe('ağ:/panel');
    expect(sw.network).toHaveBeenCalledTimes(1);
    const cached = [...sw.stores.values()].flatMap((c) => [...c.entries.keys()]);
    expect(cached).toEqual([...PRECACHE_PATHS]);
  });

  it('gezinme ağ hatasında dilin çevrimdışı sayfası; HTTP hatası olduğu gibi geçer', async () => {
    sw.network.mockRejectedValue(new TypeError('Failed to fetch'));
    const tr = await sw.dispatch({ url: `${ORIGIN}/kulupler/x`, mode: 'navigate' });
    expect(await tr!.text()).toBe(`ağ:${offlinePath('tr')}`);
    const en = await sw.dispatch({ url: `${ORIGIN}/en/kulupler`, mode: 'navigate' });
    expect(await en!.text()).toBe(`ağ:${offlinePath('en')}`);
    const enRoot = await sw.dispatch({ url: `${ORIGIN}/en`, mode: 'navigate' });
    expect(await enRoot!.text()).toBe(`ağ:${offlinePath('en')}`);
    // `/enerji` İngilizce değil.
    const other = await sw.dispatch({ url: `${ORIGIN}/enerji`, mode: 'navigate' });
    expect(await other!.text()).toBe(`ağ:${offlinePath('tr')}`);

    sw.network.mockResolvedValue(new Response('sunucu hatası', { status: 503 }));
    const failed = await sw.dispatch({ url: `${ORIGIN}/panel`, mode: 'navigate' });
    expect(failed!.status).toBe(503);
  });

  it.each([
    ['/api/v1/me', 'GET', 'cors'],
    ['/api/v1/me/export', 'GET', 'navigate'],
    ['/api/v1/auth/login', 'POST', 'cors'],
    ['/panel', 'POST', 'navigate'],
    ['/_next/static/chunks/app.js', 'GET', 'no-cors'],
    ['/pwa/icon-192.png?x=1', 'GET', 'no-cors'],
    ['/healthz', 'GET', 'cors'],
  ])('%s (%s, %s) işlenmez: tarayıcı kendisi ister', async (path, method, mode) => {
    expect(await sw.dispatch({ url: `${ORIGIN}${path}`, method, mode })).toBeUndefined();
    expect(sw.network).not.toHaveBeenCalled();
  });

  it('başka origin işlenmez', async () => {
    expect(
      await sw.dispatch({ url: 'https://depo.koro.test/pwa/icon-192.png', mode: 'navigate' }),
    ).toBeUndefined();
  });

  it('kabuk dosyası önbellekten, ağa gitmeden', async () => {
    const res = await sw.dispatch({ url: `${ORIGIN}/pwa/icon-512.png`, mode: 'no-cors' });
    expect(await res!.text()).toBe('ağ:/pwa/icon-512.png');
    expect(sw.network).not.toHaveBeenCalled();
  });

  it('push işleyicisi yer tutucu; izin istemi ve abonelik yok', () => {
    expect(sw.listeners.has('push')).toBe(true);
    expect(() => sw.listeners.get('push')!({})).not.toThrow();
    expect(sw.source).not.toMatch(/requestPermission|pushManager|subscribe|showNotification/);
    expect(sw.source).not.toMatch(/importScripts|eval\(|new Function/);
  });
});

describe('shellVersion', () => {
  it('aynı içerik aynı sürüm, içerik değişince başka sürüm', () => {
    expect(shellVersion(['a', 'b'])).toBe(shellVersion(['a', 'b']));
    expect(shellVersion(['a', 'b'])).not.toBe(shellVersion(['a', 'c']));
    expect(shellVersion(['ab', ''])).not.toBe(shellVersion(['a', 'b']));
    expect(shellVersion(['x'])).toMatch(/^[0-9a-f]{16}$/);
  });
});
