import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetServerEnvForTests } from '@/lib/env';
import { SESSION_COOKIE } from '@/lib/session';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const { POST } = await import('./route');
const { MAX_ONE_CLICK_BODY_BYTES } = await import('@/features/unsubscribe/server/one-click');

const TOKEN = 'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';
const GO_PATH = '*/api/v1/unsubscribe-links/:token';

type Init = {
  token?: string;
  body?: BodyInit;
  contentType?: string | null;
  headers?: Record<string, string>;
};

/** Posta sağlayıcısının isteği (proxy yeniden yazımından sonra handler'a gelen hâli). */
function oneClick({
  token = TOKEN,
  body = 'List-Unsubscribe=One-Click',
  contentType = 'application/x-www-form-urlencoded',
  headers = {},
}: Init = {}) {
  const h = new Headers({
    host: 'koro.example',
    'user-agent': 'GoogleOneClickUnsubscribe/1.0',
    'x-forwarded-for': '198.51.100.20',
    ...headers,
  });
  if (contentType) h.set('content-type', contentType);
  const request = new Request(`http://web:3000/api/one-click-unsubscribe/${token}`, {
    method: 'POST',
    headers: h,
    body,
    // Akış gövdesi (kopan bağlantı testi) için Node'un istediği seçenek; diğer gövdelerde etkisiz.
    duplex: 'half',
  } as RequestInit);
  incoming.headers = request.headers;
  return POST(request, { params: Promise.resolve({ token }) });
}

/** Go'ya giden istekleri toplar; `answer` Go'nun yanıtı. */
function goRecorder(answer: () => Response = () => new HttpResponse(null, { status: 204 })) {
  const requests: Request[] = [];
  server.use(
    http.post(GO_PATH, ({ request }) => {
      requests.push(request.clone());
      return answer();
    }),
  );
  return requests;
}

function expectPrivateHeaders(res: Response) {
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  expect(res.headers.get('location')).toBeNull();
}

const consoleSpies = () =>
  (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => undefined),
  );

beforeEach(() => {
  vi.stubEnv('KORO_API_WEB_KEY', 'web-key-0123456789abcdefghijklmnopqrstuv');
  resetServerEnvForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
  vi.restoreAllMocks();
});

describe('POST /api/one-click-unsubscribe/[token] (RFC 8058)', () => {
  it('cookie’siz, JS’siz, CSRF belirteçsiz sağlayıcı isteği → Go confirmUnsubscribe → 204', async () => {
    const go = goRecorder();
    const res = await oneClick({
      headers: { cookie: `${SESSION_COOKIE}=tok_ABC; theme=dark`, 'x-request-id': 'req-9' },
    });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expectPrivateHeaders(res);

    expect(go).toHaveLength(1);
    const sent = go[0]!;
    expect(new URL(sent.url).pathname).toBe(`/api/v1/unsubscribe-links/${TOKEN}`);
    // Kimlik yalnız yoldaki belirteç: oturum cookie'si ve web anahtarı gitmez; hız sınırı için istemci IP'si gider.
    expect(sent.headers.get('cookie')).toBeNull();
    expect(sent.headers.get('x-koro-web-key')).toBeNull();
    expect(sent.headers.get('x-forwarded-for')).toBe('198.51.100.20');
    expect(sent.headers.get('user-agent')).toBe('GoogleOneClickUnsubscribe/1.0');
    expect(sent.headers.get('x-request-id')).toBe('req-9');
  });

  it('multipart/form-data gövdesi de kabul edilir', async () => {
    const go = goRecorder();
    const form = new FormData();
    form.set('List-Unsubscribe', 'One-Click');
    const res = await oneClick({ body: form, contentType: null });
    expect(res.status).toBe(204);
    expect(go).toHaveLength(1);
  });

  it.each([
    ['başka değer', 'List-Unsubscribe=Yes', 'application/x-www-form-urlencoded', 400, 'bad_request'],
    ['boş gövde', '', 'application/x-www-form-urlencoded', 400, 'bad_request'],
    ['düz metin', 'List-Unsubscribe=One-Click', 'text/plain', 415, 'unsupported_media_type'],
    ['JSON', '{"List-Unsubscribe":"One-Click"}', 'application/json', 415, 'unsupported_media_type'],
    [
      'çok büyük',
      `List-Unsubscribe=One-Click&x=${'a'.repeat(MAX_ONE_CLICK_BODY_BYTES)}`,
      'application/x-www-form-urlencoded',
      413,
      'payload_too_large',
    ],
  ])('gövde RFC 8058 biçiminde değil (%s) → %i, Go çağrılmaz', async (_, body, type, status, code) => {
    const go = goRecorder();
    const res = await oneClick({ body, contentType: type });
    expect(res.status).toBe(status);
    expect(((await res.json()) as { code: string }).code).toBe(code);
    expectPrivateHeaders(res);
    expect(go).toHaveLength(0);
  });

  it('gövde okunurken bağlantı koparsa → 400 bad_request (fırlatmaz, log yok), Go çağrılmaz', async () => {
    const spies = consoleSpies();
    const go = goRecorder();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new TypeError('terminated'));
      },
    });
    const res = await oneClick({ body });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe('bad_request');
    expectPrivateHeaders(res);
    expect(go).toHaveLength(0);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it.each([
    ['cross-site', { 'sec-fetch-site': 'cross-site' }],
    ['same-site', { 'sec-fetch-site': 'same-site' }],
    ['eski tarayıcı, başka Origin', { origin: 'https://evil.example' }],
    ['Origin "null"', { origin: 'null' }],
  ])('başka siteden tarayıcı isteği (%s) → 403 csrf_rejected (Go’nun kuralı)', async (_, headers) => {
    const go = goRecorder();
    const res = await oneClick({ headers });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe('csrf_rejected');
    expect(go).toHaveLength(0);
  });

  it.each([
    ['same-origin', { 'sec-fetch-site': 'same-origin' }],
    ['none (kullanıcının kendisi)', { 'sec-fetch-site': 'none' }],
    ['aynı Origin', { origin: 'https://koro.example' }],
  ])('aynı kaynak (%s) geçer', async (_, headers) => {
    goRecorder();
    expect((await oneClick({ headers })).status).toBe(204);
  });

  it.each([
    ['yol enjeksiyonu', 'a/../../auth/sessions'],
    ['çok uzun', 'A'.repeat(201)],
    ['nokta', 'abc.def'],
  ])('biçim dışı belirteç (%s) → 422 tek genel kod, Go çağrılmaz', async (_, token) => {
    const go = goRecorder();
    const res = await oneClick({ token });
    expect(res.status).toBe(422);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('consent.invalid_unsubscribe_link');
    expect(go).toHaveLength(0);
  });

  it('Go 422 (bozuk/süresi dolmuş) → 422 aynı kod; detay ve belirteç yanıta girmez, hiçbir şey loglanmaz', async () => {
    const spies = consoleSpies();
    server.use(
      problem('post', '/api/v1/unsubscribe-links/:token', {
        code: 'consent.invalid_unsubscribe_link',
        status: 422,
        detail: `token ${TOKEN} expired`,
        instance: `/api/v1/unsubscribe-links/${TOKEN}`,
      }),
    );
    const res = await oneClick();
    expect(res.status).toBe(422);
    expectPrivateHeaders(res);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      type: 'urn:koro:problem:consent.invalid_unsubscribe_link',
      title: 'Invalid or expired unsubscribe link',
      status: 422,
      code: 'consent.invalid_unsubscribe_link',
    });
    expect(text).not.toContain(TOKEN);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('Go 429 → 429 rate_limited; Retry-After aynen iletilir (WEB-067)', async () => {
    server.use(
      problem(
        'post',
        '/api/v1/unsubscribe-links/:token',
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '120' } },
      ),
    );
    const res = await oneClick();
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('120');
    expectPrivateHeaders(res);
    expect(((await res.json()) as { code: string }).code).toBe('rate_limited');
  });

  it('Go 429 başlıksız → Retry-After yok', async () => {
    server.use(problem('post', '/api/v1/unsubscribe-links/:token', { code: 'rate_limited', status: 429 }));
    const res = await oneClick();
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBeNull();
  });

  it.each([
    ['Go 500', () => HttpResponse.json({ code: 'internal_error' }, { status: 500 })],
    ['Go’ya ulaşılamıyor', () => HttpResponse.error()],
  ])('%s → 503 unavailable (sağlayıcı yeniden deneyebilir), log yok', async (_, answer) => {
    const spies = consoleSpies();
    goRecorder(answer);
    const res = await oneClick();
    expect(res.status).toBe(503);
    expectPrivateHeaders(res);
    expect(((await res.json()) as { code: string }).code).toBe('unavailable');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
