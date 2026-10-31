import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { getGetUnsubscribeLinkMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import { SESSION_COOKIE } from '@/lib/session';
import { problem, server } from '@/test/msw';

const incoming = vi.hoisted(() => ({
  headers: new Headers({
    cookie: 'placeholder',
    'x-forwarded-for': '203.0.113.9',
  }),
}));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));

const { loadUnsubscribeLink } = await import('./load');

const TOKEN = 'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';
/** BE-153'ün opak belirteci (43 karakter base64url). */
const OPAQUE = 'q3J0Yv9mZ2xhZ1-_c2VjcmV0LXJhbmRvbS1ieXRlczA';
const PATH = '/api/v1/unsubscribe-links/:token';

describe('loadUnsubscribeLink', () => {
  it('geçerli bağlantı → yalnız amaç; cookie’siz, istemci IP’li, yan etkisiz GET', async () => {
    incoming.headers.set('cookie', `${SESSION_COOKIE}=tok_ABC`);
    const seen: Request[] = [];
    server.use(
      getGetUnsubscribeLinkMockHandler(({ request }) => {
        seen.push(request);
        return { purpose_code: 'commercial_email' };
      }),
    );
    expect(await loadUnsubscribeLink(TOKEN)).toEqual({
      state: 'ready',
      purpose: 'commercial_email',
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.method).toBe('GET');
    expect(new URL(seen[0]!.url).pathname).toBe(`/api/v1/unsubscribe-links/${TOKEN}`);
    expect(seen[0]!.headers.get('cookie')).toBeNull();
    expect(seen[0]!.headers.get('x-forwarded-for')).toBe('203.0.113.9');
  });

  it('opak belirteç (BE-153) de Go’ya aynen gider', async () => {
    const seen: string[] = [];
    server.use(
      getGetUnsubscribeLinkMockHandler(({ request }) => {
        seen.push(new URL(request.url).pathname);
        return { purpose_code: 'commercial_email' };
      }),
    );
    expect(await loadUnsubscribeLink(OPAQUE)).toEqual({
      state: 'ready',
      purpose: 'commercial_email',
    });
    expect(seen).toEqual([`/api/v1/unsubscribe-links/${OPAQUE}`]);
  });

  it('biçim dışı belirteç Go’ya gitmez → invalid', async () => {
    let calls = 0;
    server.use(
      http.get(`*${PATH}`, () => {
        calls += 1;
        return HttpResponse.json({ purpose_code: 'commercial_email' });
      }),
    );
    for (const token of ['', 'a/../me', 'A'.repeat(201), 'x.y', 'A'.repeat(44)]) {
      expect(await loadUnsubscribeLink(token)).toEqual({ state: 'invalid' });
    }
    expect(calls).toBe(0);
  });

  it.each([
    [422, 'consent.invalid_unsubscribe_link', 'invalid'],
    [403, 'forbidden', 'invalid'],
    [429, 'rate_limited', 'unavailable'],
    [500, 'internal_error', 'unavailable'],
  ])('Go %i → %s', async (status, code, state) => {
    server.use(problem('get', PATH, { status, code }));
    expect(await loadUnsubscribeLink(TOKEN)).toEqual({ state });
  });

  it('Go’ya ulaşılamıyor → unavailable (fırlatmaz)', async () => {
    server.use(http.get(`*${PATH}`, () => HttpResponse.error()));
    expect(await loadUnsubscribeLink(TOKEN)).toEqual({ state: 'unavailable' });
  });
});
