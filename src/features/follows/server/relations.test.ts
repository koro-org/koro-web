import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';

const serverFetch = vi.fn();

vi.mock('@/lib/api/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/api/http')>('@/lib/api/http')),
  serverFetch: (...args: unknown[]) => serverFetch(...args),
}));

const { myOrgRelations } = await import('./relations');

const A = '0192f0a4-1111-7000-8000-000000000001';
const B = '0192f0a4-1111-7000-8000-000000000002';

const item = (org_id: string, over: object = {}) => ({
  org_id,
  following: false,
  muted: false,
  membership_status: 'none',
  ...over,
});

beforeEach(() => {
  serverFetch.mockReset();
});

describe('myOrgRelations (listMyOrgRelations, BE-122)', () => {
  it('sayfanın bütün org’ları tek oturumlu çağrıda; tekrar eden ve biçim dışı kimlik gitmez', async () => {
    serverFetch.mockResolvedValue({
      status: 200,
      data: { items: [item(A, { following: true }), item(B, { membership_status: 'pending' })] },
    });
    const relations = await myOrgRelations([A, B, A, 'x']);
    expect(serverFetch).toHaveBeenCalledTimes(1);
    const url = new URL(serverFetch.mock.calls[0]![0] as string, 'http://x');
    expect(url.pathname).toBe('/api/v1/me/org-relations');
    expect(url.searchParams.getAll('org_id')).toEqual([A, B]);
    expect(relations?.get(A)).toEqual({ following: true, muted: false, membership: 'none' });
    expect(relations?.get(B)).toEqual({ following: false, muted: false, membership: 'pending' });
  });

  it('sözleşme sınırı (50) aşılırsa parçalara bölünür', async () => {
    const ids = Array.from(
      { length: 51 },
      (_, i) => `0192f0a4-1111-7000-8000-${String(i).padStart(12, '0')}`,
    );
    serverFetch.mockImplementation(async (path: string) => ({
      status: 200,
      data: {
        items: new URL(path, 'http://x').searchParams.getAll('org_id').map((id) => item(id)),
      },
    }));
    const relations = await myOrgRelations(ids);
    expect(serverFetch).toHaveBeenCalledTimes(2);
    expect(relations?.size).toBe(51);
  });

  it('kimlik yoksa istek yok', async () => {
    expect(await myOrgRelations(['bozuk'])).toEqual(new Map());
    expect(serverFetch).not.toHaveBeenCalled();
  });

  it('401 → null (giriş bağlantısı)', async () => {
    serverFetch.mockRejectedValue(new ApiError(401, { code: 'unauthenticated' }));
    expect(await myOrgRelations([A])).toBeNull();
  });

  it('başka hata → boş (düğmeler açma eylemiyle)', async () => {
    serverFetch.mockRejectedValue(new ApiError(503, { code: 'unavailable' }));
    expect(await myOrgRelations([B])).toEqual(new Map());
  });
});
