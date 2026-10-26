import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';

const serverFetch = vi.fn();
const redirect = vi.fn((_: unknown): never => {
  throw new Error('NEXT_REDIRECT');
});

vi.mock('@/lib/api/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/http')>('@/lib/api/http')),
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));
vi.mock('@/i18n/navigation', () => ({ redirect: (arg: unknown) => redirect(arg) }));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'tr' }));

const { fetchMine, fetchMineVersioned } = await import('./fetch');

type R = { status: 200; data: { ok: boolean } } | { status: 404; data: unknown };

beforeEach(() => {
  serverFetch.mockReset();
  redirect.mockClear();
});

describe('fetchMine', () => {
  it('oturumlu okuma (serverFetch) gövdeyi döndürür', async () => {
    serverFetch.mockResolvedValue({ status: 200, data: { ok: true } });
    await expect(fetchMine<R>('/api/v1/me/follows')).resolves.toEqual({ ok: true });
    expect(serverFetch).toHaveBeenCalledWith('/api/v1/me/follows');
  });

  it('search: kişisel ölçütlü liste POST gövdesiyle okunur (BE-128), adres dizgisiz', async () => {
    serverFetch.mockResolvedValue({ status: 200, data: { ok: true } });
    const search = { status: 'active', limit: 25 };
    await expect(
      fetchMine<R>('/api/v1/admin/legal-parties/search', { search, missing: [404] }),
    ).resolves.toEqual({ ok: true });
    expect(serverFetch).toHaveBeenCalledWith('/api/v1/admin/legal-parties/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(search),
    });
  });

  it('401 → giriş; missing durumu → null; diğerleri fırlar', async () => {
    serverFetch.mockRejectedValue(new ApiError(401, { code: 'unauthenticated' }));
    await expect(fetchMine<R>('/x')).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith({ href: '/giris', locale: 'tr' });

    serverFetch.mockRejectedValue(new ApiError(404, { code: 'not_found' }));
    await expect(fetchMine<R>('/x', { missing: [404] })).resolves.toBeNull();
    await expect(fetchMine<R>('/x')).rejects.toBeInstanceOf(ApiError);

    serverFetch.mockRejectedValue(new ApiError(503, { code: 'unavailable' }));
    await expect(fetchMine<R>('/x', { missing: [404] })).rejects.toMatchObject({ status: 503 });
  });

  it('missing Go sorun kodu da olabilir: yalnız o kod null, aynı durumlu başka hata fırlar', async () => {
    const opts = { missing: ['students.verification_required'] } as const;
    serverFetch.mockRejectedValue(
      new ApiError(403, { code: 'students.verification_required', status: 403 }),
    );
    await expect(fetchMine<R>('/api/v1/me/student-profile', opts)).resolves.toBeNull();
    serverFetch.mockRejectedValue(new ApiError(403, { code: 'forbidden', status: 403 }));
    await expect(fetchMine<R>('/api/v1/me/student-profile', opts)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('fetchMineVersioned', () => {
  it('gövde + ETag (If-Match için); yoksa etag tanımsız; kurallar fetchMine ile aynı', async () => {
    serverFetch.mockResolvedValue({
      status: 200,
      data: { ok: true },
      headers: new Headers({ ETag: '"v3"' }),
    });
    await expect(fetchMineVersioned<R>('/api/v1/orgs/x')).resolves.toEqual({
      data: { ok: true },
      etag: '"v3"',
    });
    serverFetch.mockResolvedValue({ status: 200, data: { ok: true }, headers: new Headers() });
    await expect(fetchMineVersioned<R>('/x')).resolves.toEqual({ data: { ok: true } });
    serverFetch.mockRejectedValue(new ApiError(404, { code: 'not_found' }));
    await expect(fetchMineVersioned<R>('/x', { missing: [404] })).resolves.toBeNull();
    serverFetch.mockRejectedValue(new ApiError(401, { code: 'unauthenticated' }));
    await expect(fetchMineVersioned<R>('/x')).rejects.toThrow('NEXT_REDIRECT');
  });
});
