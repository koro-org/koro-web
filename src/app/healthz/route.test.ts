import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));

const { GET } = await import('./route');
const { installGracefulShutdown, resetShutdownForTests } = await import('@/lib/shutdown');

afterEach(() => resetShutdownForTests());

describe('GET /healthz', () => {
  it('çalışırken 200, önbelleksiz', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('kapanış başlayınca 503', async () => {
    const listeners: ((s: 'SIGTERM' | 'SIGINT') => void)[] = [];
    installGracefulShutdown({
      delayMs: 1000,
      target: {
        listeners: () => [],
        removeListener: () => {},
        on: (_e, l) => listeners.push(l),
        exit: () => {},
      },
      setTimer: () => {},
      log: () => {},
    });
    listeners[0]?.('SIGTERM');
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'draining' });
  });
});
