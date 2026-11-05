import { runInNewContext } from 'node:vm';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { appLinkRedirect } from '@/lib/app-links';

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
  push: { title: 'Koro', icon: '/pwa/icon-192.png', fallbackPath: '/bildirimler' },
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
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async (): Promise<FakeWindow[]> => []),
      openWindow: vi.fn(async () => null),
    },
    registration: { showNotification: vi.fn(async () => {}) },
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

  /** `push` olayı: yük `json()` ile okunur (bozuk yük → hata fırlatır). */
  async function push(data: unknown) {
    const pending: Promise<unknown>[] = [];
    const event = {
      data:
        data === undefined
          ? null
          : {
              json: () => (typeof data === 'string' ? JSON.parse(data) : data),
            },
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    };
    listeners.get('push')!(event);
    await Promise.all(pending);
    return self.registration.showNotification.mock.calls.at(-1) as unknown as [
      string,
      NotificationOptions & { data: { link?: string } },
    ];
  }

  async function click(data: unknown) {
    const pending: Promise<unknown>[] = [];
    const notification = { data, close: vi.fn() };
    listeners.get('notificationclick')!({
      notification,
      waitUntil: (p: Promise<unknown>) => pending.push(p),
    });
    await Promise.all(pending);
    return notification;
  }

  return { listeners, stores, network, caches, self, lifecycle, dispatch, push, click, source };
}

type FakeWindow = {
  url: string;
  focus: () => Promise<FakeWindow>;
  navigate: (url: string) => Promise<FakeWindow | null>;
};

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

  it('service worker izin istemez, abone olmaz (yalnız sayfada, kullanıcı eylemiyle); betik içe aktarımı yok', () => {
    expect(sw.source).not.toMatch(/requestPermission|pushManager|subscribe/);
    expect(sw.source).not.toMatch(/importScripts|eval\(|new Function|innerHTML/);
  });
});

describe('service worker: push', () => {
  let sw: ReturnType<typeof setup>;
  beforeEach(() => {
    sw = setup();
  });

  it('yükten düz metin bildirim; data’dan yalnız doğrulanmış bağlantı kalır', async () => {
    const [title, options] = await sw.push({
      title: 'Kaydın onaylandı',
      body: 'Bahar Kariyer Günü <b>kaydın</b> onaylandı.',
      tag: 'd-1',
      data: {
        kind: 'registration.approved',
        delivery_id: 'd-1',
        registration_id: 'r-1',
        link: '/me/registrations/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c05',
      },
    });
    expect(title).toBe('Kaydın onaylandı');
    expect(options).toEqual({
      body: 'Bahar Kariyer Günü <b>kaydın</b> onaylandı.',
      tag: 'd-1',
      icon: '/pwa/icon-192.png',
      data: { link: '/me/registrations/0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c05' },
    });
  });

  it('bozuk ya da boş yükte de bildirim gösterilir (sabit başlık, bağlantı yok); metin kırpılır', async () => {
    expect(await sw.push('{bozuk')).toEqual(['Koro', { icon: '/pwa/icon-192.png', data: {} }]);
    expect(await sw.push(undefined)).toEqual(['Koro', { icon: '/pwa/icon-192.png', data: {} }]);
    expect(await sw.push({ title: 42, body: ['x'], data: 'y' })).toEqual([
      'Koro',
      { icon: '/pwa/icon-192.png', data: {} },
    ]);
    const [title, options] = await sw.push({ title: 'a'.repeat(500), body: 'b'.repeat(2000) });
    expect(title).toHaveLength(120);
    expect(options.body).toHaveLength(500);
  });

  it.each([
    ['https://kotu.example/x'],
    ['//kotu.example/x'],
    ['/\\kotu.example/x'],
    ['\\kotu.example'],
    ['javascript:alert(1)'],
    ['/me/x\nLocation: y'],
    ['/api/v1/me'],
    ['/api'],
    ['me/registrations'],
    [''],
    [42],
    ['/' + 'a'.repeat(600)],
  ])('geçersiz bağlantı saklanmaz: %s', async (link) => {
    const [, options] = await sw.push({ title: 't', tag: 'x', data: { link } });
    expect(options.data).toEqual({});
  });

  it('tıklama: açık pencere bağlantıya götürülür ve öne gelir', async () => {
    const navigate = vi.fn(async () => win);
    const win: FakeWindow = { url: `${ORIGIN}/panel`, focus: vi.fn(async () => win), navigate };
    const other: FakeWindow = {
      url: 'https://baska.example/',
      focus: vi.fn(async () => other),
      navigate: vi.fn(),
    };
    sw.self.clients.matchAll.mockResolvedValue([other, win]);
    const notification = await sw.click({ link: '/me/registrations/x?a=1' });
    expect(notification.close).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(`${ORIGIN}/me/registrations/x?a=1`);
    expect(other.focus).not.toHaveBeenCalled();
    expect(sw.self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('tıklama: pencere yoksa ya da yönlendirilemezse yeni pencere', async () => {
    await sw.click({ link: '/me/terms' });
    expect(sw.self.clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}/me/terms`);

    const win: FakeWindow = {
      url: `${ORIGIN}/`,
      focus: vi.fn(async () => win),
      navigate: vi.fn(async () => {
        throw new TypeError('not controlled');
      }),
    };
    sw.self.clients.matchAll.mockResolvedValue([win]);
    await sw.click({ link: '/posts/x' });
    expect(sw.self.clients.openWindow).toHaveBeenLastCalledWith(`${ORIGIN}/posts/x`);
  });

  it('tıklama: org bağlantısı Go yoluyla açılır; proxy onu oturumlu çözücüye götürür (WEB-061)', async () => {
    const org = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
    const order = '0192f0a4-1111-7000-8000-000000000001';
    const link = `/orgs/${org}/orders/${order}`;
    await sw.click({ link });
    expect(sw.self.clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}${link}`);
    expect(appLinkRedirect(link)).toBe(`/bildirim-ac${link}`);
  });

  it.each([[undefined], [null], [{}], [{ link: 'https://kotu.example' }], [{ link: '//kotu' }]])(
    'tıklama: bağlantı yok ya da geçersiz → bildirimler sayfası (%j)',
    async (data) => {
      await sw.click(data);
      expect(sw.self.clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}/bildirimler`);
    },
  );
});

describe('shellVersion', () => {
  it('aynı içerik aynı sürüm, içerik değişince başka sürüm', () => {
    expect(shellVersion(['a', 'b'])).toBe(shellVersion(['a', 'b']));
    expect(shellVersion(['a', 'b'])).not.toBe(shellVersion(['a', 'c']));
    expect(shellVersion(['ab', ''])).not.toBe(shellVersion(['a', 'b']));
    expect(shellVersion(['x'])).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('buildPwaShell', () => {
  it('push yapılandırması: varsayılan dilde uygulama adı, kabuktaki simge, bildirimler sayfası', async () => {
    const { buildPwaShell } = await import('./server');
    const shell = await buildPwaShell();
    const config = JSON.parse(/^const CONFIG = (.*);$/m.exec(shell.serviceWorker)![1]!);
    expect(config.push).toEqual({
      title: 'Koro',
      icon: '/pwa/icon-192.png',
      fallbackPath: '/bildirimler',
    });
    expect(PRECACHE_PATHS).toContain(config.push.icon);
  });
});
