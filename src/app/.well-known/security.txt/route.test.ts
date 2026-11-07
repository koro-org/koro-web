import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));

const { GET } = await import('./route');
const { resetServerEnvForTests } = await import('@/lib/env');

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

describe('GET /.well-known/security.txt', () => {
  it('KORO_SECURITY_CONTACT yoksa 404 (yer tutucu yayımlanmaz)', async () => {
    vi.stubEnv('KORO_SECURITY_CONTACT', '');
    const res = await GET();
    expect(res.status).toBe(404);
  });

  it('iletişim verilince düz metin, çıplak e-postaya mailto: eklenir', async () => {
    vi.stubEnv('KORO_SECURITY_CONTACT', 'guvenlik@koro.example');
    vi.stubEnv('KORO_SECURITY_POLICY_URL', '');
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    const body = await res.text();
    expect(body).toMatch(/^Contact: mailto:guvenlik@koro\.example$/m);
    expect(body).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T00:00:00\.000Z$/m);
    expect(body).toContain('Preferred-Languages: tr, en');
    expect(body).toMatch(/^Policy: https?:\/\/[^/]+\/guvenlik$/m); // ayar yok → site içi sayfa (WEB-079)
  });
});
