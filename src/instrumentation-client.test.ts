import { expect, it, vi } from 'vitest';

it('zod yüklenince `jitless` ayarını görür ve `Function` denemez (CSP)', async () => {
  vi.resetModules();
  Reflect.deleteProperty(globalThis, '__zod_globalConfig');
  await import('./instrumentation-client');
  const compile = vi.fn();
  vi.stubGlobal('Function', compile);
  try {
    const { z } = await import('zod');
    expect(z.config().jitless).toBe(true);
    expect(z.object({ ad: z.string() }).parse({ ad: 'Deniz' })).toEqual({ ad: 'Deniz' });
    expect(compile).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
