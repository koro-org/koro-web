import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetServerEnvForTests } from '../env';
import { DOCUMENT_RENDER_MARK } from '../html-limited-bots';
import { SESSION_COOKIE } from '../session';
import { ApiError } from './http';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const {
  anonymousFetch,
  buildForwardHeaders,
  hasSessionCookie,
  publicFetch,
  resolveApiUrl,
  serverFetch,
  withWebKey,
} = await import('./server');

const WEB_KEY = 'web-key-0123456789abcdefghijklmnopqrstuv';

const BASE = 'http://koro-api.internal:8080';

function okFetch(body: unknown = { ok: true }) {
  return vi.fn<typeof fetch>(async () => Response.json(body));
}

beforeEach(() => {
  incoming.headers = new Headers({
    cookie: `theme=dark; ${SESSION_COOKIE}=tok_ABC-123_xyz; _umami=1`,
    'accept-language': 'tr-TR,tr;q=0.9',
    'user-agent': 'Vitest/5',
    'x-forwarded-for': '203.0.113.7',
    'x-request-id': 'req-1',
    'x-nonce': 'must-not-leak',
  });
});

describe('buildForwardHeaders', () => {
  it('yalnız oturum cookie’sini iletir, diğer cookie’leri atar', () => {
    const h = buildForwardHeaders(incoming.headers);
    expect(h.get('cookie')).toBe(`${SESSION_COOKIE}=tok_ABC-123_xyz`);
    expect(h.get('x-koro-client')).toBe('web');
    expect(h.get('x-forwarded-for')).toBe('203.0.113.7');
    expect(h.get('accept-language')).toBe('tr-TR,tr;q=0.9');
    expect(h.get('x-request-id')).toBe('req-1');
    expect(h.get('x-nonce')).toBeNull();
  });

  it('proxy’nin belge işaretini User-Agent’tan söker (WEB-185)', () => {
    incoming.headers.set('user-agent', `Vitest/5 ${DOCUMENT_RENDER_MARK}`);
    expect(buildForwardHeaders(incoming.headers).get('user-agent')).toBe('Vitest/5');
  });

  it('çağıranın verdiği Cookie/Authorization başlıklarını geçirmez', () => {
    const h = buildForwardHeaders(new Headers(), { Cookie: 'x=1', Authorization: 'Bearer evil' });
    expect(h.get('cookie')).toBeNull();
    expect(h.get('authorization')).toBeNull();
  });

  it('oturum cookie’si yoksa Cookie başlığı yok', () => {
    const h = buildForwardHeaders(new Headers({ cookie: 'theme=dark' }));
    expect(h.get('cookie')).toBeNull();
  });
});

describe('serverFetch', () => {
  it('gelen isteğin oturum cookie’sini iç API adresine iletir ve önbelleğe almaz', async () => {
    const fetchImpl = okFetch({ id: 'u1' });
    const res = await serverFetch<{ data: { id: string }; status: number }>('/api/v1/me', {
      baseUrl: BASE,
      fetchImpl,
    });
    expect(res.data).toEqual({ id: 'u1' });
    expect(res.status).toBe(200);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${BASE}/api/v1/me`);
    const sent = new Headers(init?.headers);
    expect(sent.get('cookie')).toBe(`${SESSION_COOKIE}=tok_ABC-123_xyz`);
    expect(init?.cache).toBe('no-store');
    expect(init?.redirect).toBe('manual');
  });

  it('istemci IP’sini (X-Forwarded-For) her oturumlu çağrıda iletir; çağıranın başlıklarıyla ve yazmada da (BE-264)', async () => {
    // İletilmezse bütün web kullanıcılarının oturumlu çağrıları web'in tek IP'sinin kovasını paylaşır.
    const fetchImpl = okFetch();
    await serverFetch('/api/v1/me', { baseUrl: BASE, fetchImpl });
    await serverFetch('/api/v1/me/conversations', {
      baseUrl: BASE,
      fetchImpl,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'k-1' },
      body: '{}',
    });
    for (const [, init] of fetchImpl.mock.calls) {
      const sent = new Headers(init?.headers);
      expect(sent.get('x-forwarded-for')).toBe('203.0.113.7');
      expect(sent.get('cookie')).toBe(`${SESSION_COOKIE}=tok_ABC-123_xyz`);
    }
    expect(new Headers(fetchImpl.mock.calls[1]![1]?.headers).get('idempotency-key')).toBe('k-1');
  });

  it('problem+json yanıtını ApiError’a çevirir', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json(
        { type: 'urn:koro:problem:unauthenticated', title: 'Unauthenticated', status: 401 },
        { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );
    const err = (await serverFetch('/api/v1/me', { baseUrl: BASE, fetchImpl }).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.code).toBe('unauthenticated');
  });
});

describe('publicFetch', () => {
  it('cookie iletmez (public, "use cache" uyumlu)', async () => {
    const fetchImpl = okFetch();
    await publicFetch('/api/v1/clubs', { baseUrl: BASE, fetchImpl });
    const [, init] = fetchImpl.mock.calls[0]!;
    expect(new Headers(init?.headers).get('cookie')).toBeNull();
    expect(init?.cache).toBeUndefined();
  });
});

describe('anonymousFetch (WEB-037)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetServerEnvForTests();
  });

  it('cookie ve web anahtarı iletmez; istemci IP’si, UA ve istek kimliği gider; önbelleğe almaz', async () => {
    vi.stubEnv('KORO_API_WEB_KEY', WEB_KEY);
    resetServerEnvForTests();
    const fetchImpl = okFetch();
    await anonymousFetch('/api/v1/unsubscribe-links/tok', { baseUrl: BASE, fetchImpl });
    const [, init] = fetchImpl.mock.calls[0]!;
    const sent = new Headers(init?.headers);
    expect(sent.get('cookie')).toBeNull();
    expect(sent.has('x-koro-web-key')).toBe(false);
    expect(sent.get('x-forwarded-for')).toBe('203.0.113.7');
    expect(sent.get('user-agent')).toBe('Vitest/5');
    expect(sent.get('x-request-id')).toBe('req-1');
    expect(init?.cache).toBe('no-store');
    expect(init?.redirect).toBe('manual');
  });
});

describe('X-Koro-Web-Key (BE-119)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetServerEnvForTests();
  });

  function withKey() {
    vi.stubEnv('KORO_API_WEB_KEY', WEB_KEY);
    resetServerEnvForTests();
  }

  it('publicFetch GET/HEAD isteğine anahtarı ekler; cookie, Authorization, XFF yok', async () => {
    withKey();
    for (const method of [undefined, 'GET', 'HEAD']) {
      const fetchImpl = okFetch();
      await publicFetch('/api/v1/clubs', { baseUrl: BASE, fetchImpl, method });
      const sent = new Headers(fetchImpl.mock.calls[0]![1]?.headers);
      expect(sent.get('x-koro-web-key')).toBe(WEB_KEY);
      for (const name of ['cookie', 'authorization', 'x-forwarded-for', 'x-real-ip', 'forwarded']) {
        expect(sent.get(name)).toBeNull();
      }
    }
  });

  it('anahtar tanımsızsa başlık yok', async () => {
    const fetchImpl = okFetch();
    await publicFetch('/api/v1/clubs', { baseUrl: BASE, fetchImpl });
    expect(new Headers(fetchImpl.mock.calls[0]![1]?.headers).has('x-koro-web-key')).toBe(false);
  });

  it('GET/HEAD dışı public istekte başlık yok', async () => {
    withKey();
    const fetchImpl = okFetch();
    await publicFetch('/api/v1/clubs', { baseUrl: BASE, fetchImpl, method: 'POST' });
    expect(new Headers(fetchImpl.mock.calls[0]![1]?.headers).has('x-koro-web-key')).toBe(false);
  });

  it('serverFetch (oturumlu) asla göndermez; çağıranın verdiği başlık da silinir', async () => {
    withKey();
    const fetchImpl = okFetch();
    await serverFetch('/api/v1/me', {
      baseUrl: BASE,
      fetchImpl,
      headers: { 'X-Koro-Web-Key': 'caller-supplied' },
    });
    const sent = new Headers(fetchImpl.mock.calls[0]![1]?.headers);
    expect(sent.has('x-koro-web-key')).toBe(false);
    expect(sent.get('cookie')).toBe(`${SESSION_COOKIE}=tok_ABC-123_xyz`);
  });

  it('withWebKey: kimlik ya da istemci IP’si taşıyan başlıklarda eklenmez', () => {
    for (const name of ['cookie', 'authorization', 'x-forwarded-for', 'x-real-ip', 'forwarded']) {
      const h = withWebKey(new Headers({ [name]: 'x' }), 'GET', WEB_KEY);
      expect(h.has('x-koro-web-key')).toBe(false);
    }
    expect(withWebKey(new Headers(), 'get', WEB_KEY).get('x-koro-web-key')).toBe(WEB_KEY);
    expect(withWebKey(new Headers(), 'GET', undefined).has('x-koro-web-key')).toBe(false);
  });

  it('anahtar hata iletisine ve ApiError’a girmez', async () => {
    withKey();
    const failing = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const netErr = await publicFetch('/api/v1/clubs', { baseUrl: BASE, fetchImpl: failing }).catch(
      (e: unknown) => e,
    );
    expect(String(netErr)).not.toContain(WEB_KEY);
    const problemFetch = vi.fn<typeof fetch>(async () =>
      Response.json(
        { type: 'urn:koro:problem:rate_limited', title: 'Too Many Requests', status: 429 },
        { status: 429, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );
    const apiErr = (await publicFetch('/api/v1/clubs', {
      baseUrl: BASE,
      fetchImpl: problemFetch,
    }).catch((e: unknown) => e)) as ApiError;
    expect(apiErr).toBeInstanceOf(ApiError);
    expect(JSON.stringify(apiErr)).not.toContain(WEB_KEY);
    expect(apiErr.message).not.toContain(WEB_KEY);
  });
});

describe('resolveApiUrl', () => {
  it.each(['//evil.example/api', 'http://evil.example/api', 'api/v1/me', '/\\evil.example'])(
    '%s reddedilir',
    (path) => {
      expect(() => resolveApiUrl(path, BASE)).toThrow();
    },
  );

  it('taban yol önekini korur', () => {
    expect(resolveApiUrl('/api/v1/me?x=1', 'http://api:8080/').toString()).toBe(
      'http://api:8080/api/v1/me?x=1',
    );
  });
});

describe('hasSessionCookie (iyimser ipucu)', () => {
  it('oturum cookie’si varsa true', async () => {
    expect(await hasSessionCookie()).toBe(true);
  });

  it('yoksa ya da biçim dışıysa false', async () => {
    incoming.headers = new Headers({ cookie: 'theme=dark' });
    expect(await hasSessionCookie()).toBe(false);
    incoming.headers = new Headers({ cookie: `${SESSION_COOKIE}="x y"` });
    expect(await hasSessionCookie()).toBe(false);
    incoming.headers = new Headers();
    expect(await hasSessionCookie()).toBe(false);
  });
});
