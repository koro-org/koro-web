import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetMeMockHandler,
  getGetMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  connection: async () => undefined,
}));

const { loginOrSessionCheck } = await import('@/features/auth/server/session-check');
const { GET } = await import('./route');

const OLD = 'eski-belirtec-0123456789';
const NEW = 'yeni-belirtec-0123456789';
const PAGE = '/ayarlar/guvenlik?a=1';

function arrive(session: string | undefined, page?: string) {
  incoming.headers = new Headers({
    ...(session ? { cookie: `__Host-koro_session=${session}` } : {}),
    ...(page ? { 'x-koro-page-path': page } : {}),
  });
}

/** `session` çereziyle gelen sayfa okuması 401 aldı: nereye yönlenir. */
async function refused(session: string | undefined, page: string | undefined = PAGE) {
  arrive(session, page);
  return loginOrSessionCheck();
}

/** Tarayıcı denetim adresini `session` çereziyle açar; `Location` döner. */
async function check(href: string, session: string | undefined, locale = 'tr') {
  arrive(session);
  const response = await GET(new Request(new URL(href, 'http://web:3000')), {
    params: Promise.resolve({ locale }),
  });
  expect(response.status).toBe(307);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return response.headers.get('location');
}

/** `getMe`: kaç kez soruldu, hangi çerezle. */
function me() {
  const cookies: (string | null)[] = [];
  server.use(
    getGetMeMockHandler(({ request }) => {
      cookies.push(request.headers.get('cookie'));
      return getGetMeResponseMock();
    }),
  );
  return cookies;
}

beforeEach(() => vi.stubEnv('KORO_API_INTERNAL_URL', 'http://koro-api:8080'));

describe('oturum denetimi (WEB-208)', () => {
  it('çerez yenilendiyse getMe bir kez sorulur, sayfaya geri dönülür (dil korunur)', async () => {
    const cookies = me();
    const href = await refused(OLD);
    expect(new URL(href, 'http://x').pathname).toBe('/oturum-denetimi');
    await expect(check(href, NEW)).resolves.toBe(PAGE);
    expect(cookies).toEqual([`__Host-koro_session=${NEW}`]);
    await expect(check(href, NEW, 'en')).resolves.toBe(`/en${PAGE}`);
  });

  it('Next istemcisinin isteğinde yönlendirme yok: tarayıcı adresi tam sayfa açar, getMe sorulmaz', async () => {
    const cookies = me();
    const href = await refused(OLD);
    const fromRouter = (session: string) => {
      arrive(session);
      return GET(
        new Request(new URL(href, 'http://web:3000'), { headers: { 'next-url': '/tr/ayarlar' } }),
        { params: Promise.resolve({ locale: 'tr' }) },
      );
    };
    const response = await fromRouter(NEW);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain');
    expect(response.headers.get('location')).toBeNull();
    expect(cookies).toEqual([]);
    // Kapanmış oturumda giriş her zamanki gibi istemci içinde açılır.
    expect((await fromRouter(OLD)).headers.get('location')).toBe('/giris');
  });

  it('çerez aynıysa oturum kapanmıştır: getMe sorulmadan giriş', async () => {
    const cookies = me();
    await expect(check(await refused(OLD), OLD)).resolves.toBe('/giris');
    await expect(check(await refused(OLD), undefined)).resolves.toBe('/giris');
    expect(cookies).toEqual([]);
  });

  it('döngü yok: geri dönülen sayfa yeni çerezle de 401 alırsa giriş', async () => {
    const cookies = me();
    await check(await refused(OLD), NEW);
    await expect(check(await refused(NEW), NEW)).resolves.toBe('/giris');
    expect(cookies).toHaveLength(1);
  });

  it.each([401, 503])('getMe %i verirse giriş', async (status) => {
    server.use(problem('get', '/api/v1/me', { code: 'x', status }));
    await expect(check(await refused(OLD), NEW)).resolves.toBe('/giris');
  });

  it('aynı sayfanın birden çok 401’i aynı adrese yönlenir', async () => {
    await expect(refused(OLD)).resolves.toBe(await refused(OLD));
  });

  it('çerez ya da sayfa adresi yoksa doğrudan giriş', async () => {
    await expect(refused(undefined)).resolves.toBe('/giris');
    arrive(OLD);
    await expect(loginOrSessionCheck()).resolves.toBe('/giris');
  });

  it('çerezin değeri adrese girmez; dönüş yalnız site içi', async () => {
    expect(await refused(OLD)).not.toContain(OLD);
    me();
    const iz = new URL(await refused(OLD), 'http://x').searchParams.get('iz')!;
    for (const next of ['//evil.example', 'https://evil.example', '/giris', '/oturum-denetimi']) {
      const query = new URLSearchParams({ next, iz });
      await expect(check(`/oturum-denetimi?${query}`, NEW)).resolves.toBe('/panel');
    }
    await expect(check('/oturum-denetimi?next=/profil', NEW)).resolves.toBe('/giris');
  });
});
