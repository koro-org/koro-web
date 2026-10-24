import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetServerEnvForTests } from '@/lib/env';
import { sign } from '@/lib/revalidate';

const revalidateTag = vi.hoisted(() => vi.fn());
vi.mock('next/cache', () => ({ revalidateTag }));

const { POST } = await import('./route');

const SECRET = 'test-secret-0123456789abcdefghijklmnop';

function req(body: string, { secret = SECRET, ts = Math.floor(Date.now() / 1000) } = {}) {
  const t = String(ts);
  return new Request('http://web:3000/api/revalidate', {
    method: 'POST',
    headers: { 'x-koro-timestamp': t, 'x-koro-signature': sign(secret, t, body) },
    body,
  });
}

beforeEach(() => {
  revalidateTag.mockReset();
  vi.stubEnv('KORO_REVALIDATE_SECRET', SECRET);
  resetServerEnvForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

describe('POST /api/revalidate', () => {
  it('geçerli imzayla tag’leri geçersiz kılar (tekilleştirerek)', async () => {
    const res = await POST(req(JSON.stringify({ tags: ['club:a', 'club:a', 'sitemap'] })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revalidated: 2 });
    expect(revalidateTag.mock.calls).toEqual([
      ['club:a', 'max'],
      ['sitemap', 'max'],
    ]);
  });

  it('yanlış imzada 401 ve hiçbir tag’e dokunmaz', async () => {
    const res = await POST(req(JSON.stringify({ tags: ['club:a'] }), { secret: `${SECRET}-wrong` }));
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('geçersiz tag biçiminde 422', async () => {
    const res = await POST(req(JSON.stringify({ tags: ['Club A'] })));
    expect(res.status).toBe(422);
  });

  it('sır tanımlı değilse 503', async () => {
    vi.stubEnv('KORO_REVALIDATE_SECRET', '');
    resetServerEnvForTests();
    const res = await POST(req(JSON.stringify({ tags: ['club:a'] })));
    expect(res.status).toBe(503);
  });
});
