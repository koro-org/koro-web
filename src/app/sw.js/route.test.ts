import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));

const { GET } = await import('./route');
const { resetServerEnvForTests } = await import('@/lib/env');

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

describe('GET /sw.js', () => {
  it('betik: JavaScript, önbelleksiz güncelleme, kendi CSP’si, sürümlü önbellek adı', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'none'");
    const body = await res.text();
    expect(body).toMatch(/const CONFIG = \{"precache":\[.*"version":"[0-9a-f]{16}"\};/);
    expect(body).toContain('/pwa/offline.en.html');
    // Aynı süreçte aynı içerik → aynı sürüm (gereksiz güncelleme yok).
    expect(await (await GET()).text()).toBe(body);
  });

  it('KORO_SERVICE_WORKER=off → 404 (acil kapatma)', async () => {
    vi.stubEnv('KORO_SERVICE_WORKER', 'off');
    const res = await GET();
    expect(res.status).toBe(404);
  });
});
