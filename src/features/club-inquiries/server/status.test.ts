import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';
import { digestOf } from '@/test/next-cache';

const fetchMine = vi.hoisted(() => vi.fn());
vi.mock('@/features/me/server/fetch', () => ({ fetchMine }));

const { inquiriesOpen, requireInquiries } = await import('./status');

const ctx = { orgId: '0192f0a4-2222-7000-8000-000000000001', management: true };

beforeEach(() => {
  fetchMine.mockReset();
});

describe('yazışma kapısı (WEB-189)', () => {
  it('açıkken sayfa açılır', async () => {
    fetchMine.mockResolvedValue({ enabled: true });
    expect(await inquiriesOpen(ctx)).toBe(true);
    expect(fetchMine).toHaveBeenCalledWith(`/api/v1/orgs/${ctx.orgId}/club-inquiry-status`);
    await expect(requireInquiries(ctx)).resolves.toBeUndefined();
  });

  it('kapalıyken ve okunamayınca giriş noktası yok, sayfa bulunamadı', async () => {
    fetchMine.mockResolvedValue({ enabled: false });
    expect(await inquiriesOpen(ctx)).toBe(false);
    expect(await digestOf(requireInquiries(ctx))).toMatch(/404/);
    for (const error of [
      new ApiError(500, { code: 'internal_error', status: 500 }),
      new ApiError(403, { code: 'forbidden', status: 403 }),
      new TypeError('fetch failed'),
    ]) {
      fetchMine.mockImplementation(async () => {
        throw error;
      });
      expect(await inquiriesOpen(ctx)).toBe(false);
      expect(await digestOf(requireInquiries(ctx))).toMatch(/404/);
    }
  });

  it('yönetim menüsü görünmeyen üyede sorulmaz', async () => {
    expect(await inquiriesOpen({ ...ctx, management: false })).toBe(false);
    expect(fetchMine).not.toHaveBeenCalled();
  });

  it('giriş yönlendirmesi yutulmaz', async () => {
    fetchMine.mockImplementation(async () => {
      throw Object.assign(new Error('NEXT_REDIRECT'), {
        digest: 'NEXT_REDIRECT;replace;/giris;307;',
      });
    });
    await expect(inquiriesOpen(ctx)).rejects.toThrow('NEXT_REDIRECT');
  });
});
