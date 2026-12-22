import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';

const serverFetch = vi.fn();
const redirect = vi.fn((_: unknown): never => {
  throw new Error('NEXT_REDIRECT');
});

vi.mock('@/lib/api/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/http')>('@/lib/api/http')),
  serverFetch: (...args: unknown[]) => serverFetch(...args),
  sessionCookieTrace: async () => undefined,
}));
vi.mock('@/i18n/navigation', () => ({ redirect: (arg: unknown) => redirect(arg) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));

const { getCurrentUser } = await import('./current-user');

beforeEach(() => {
  serverFetch.mockReset();
  redirect.mockClear();
});

describe('getCurrentUser', () => {
  it('Go’nun getMe yanıtını oturum cookie’siyle (serverFetch) alır', async () => {
    serverFetch.mockResolvedValue({ status: 200, data: { first_name: 'Deniz' } });
    await expect(getCurrentUser()).resolves.toEqual({ first_name: 'Deniz' });
    expect(serverFetch).toHaveBeenCalledWith('/api/v1/me');
  });

  it('401’de girişe yönlendirir (dil korunur)', async () => {
    serverFetch.mockRejectedValue(new ApiError(401, { code: 'unauthenticated', status: 401 }));
    await expect(getCurrentUser()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith({ href: '/giris', locale: 'en' });
  });

  it('diğer hatalar yönlendirmez', async () => {
    serverFetch.mockRejectedValue(new ApiError(503, { code: 'unavailable', status: 503 }));
    await expect(getCurrentUser()).rejects.toBeInstanceOf(ApiError);
    expect(redirect).not.toHaveBeenCalled();
  });
});
