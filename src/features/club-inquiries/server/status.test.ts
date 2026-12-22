import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/http';
import { digestOf } from '@/test/next-cache';

const fetchMine = vi.hoisted(() => vi.fn());
vi.mock('@/features/me/server/fetch', () => ({ fetchMine }));

const { inquiriesOpen, inquiryMenu, requireInquiries } = await import('./status');

const ctx = { orgId: '0192f0a4-2222-7000-8000-000000000001', management: true };

beforeEach(() => {
  fetchMine.mockReset();
});

describe('yazışma kapısı (WEB-189)', () => {
  it('açıkken sayfa açılır', async () => {
    fetchMine.mockResolvedValue({ enabled: true });
    expect(await inquiriesOpen(ctx)).toBe(true);
    expect(fetchMine).toHaveBeenCalledWith(`/api/v1/orgs/${ctx.orgId}/club-inquiry-status`);
    await expect(requireInquiries(ctx)).resolves.toEqual({ mfaRequired: false });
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

  it('menü sayısı (WEB-203): açıkken `attention_count`; kapalıyken sorulmaz', async () => {
    fetchMine.mockImplementation(async (url: string) =>
      url.endsWith('/club-inquiry-status')
        ? { enabled: true }
        : { unread_count: 2, waiting_count: 2, attention_count: 3 },
    );
    expect(await inquiryMenu(ctx)).toEqual({ open: true, attention: 3 });
    expect(fetchMine).toHaveBeenLastCalledWith(`/api/v1/orgs/${ctx.orgId}/club-inquiry-counts`);

    fetchMine.mockReset();
    fetchMine.mockResolvedValue({ enabled: false });
    expect(await inquiryMenu(ctx)).toEqual({ open: false, attention: 0 });
    expect(fetchMine.mock.calls.map(([url]) => url)).toEqual([
      `/api/v1/orgs/${ctx.orgId}/club-inquiry-status`,
    ]);
  });

  it('sayı okunamazsa (arada kapanan özelliğin 404’ü dahil) rozet yok, menü durur (WEB-203)', async () => {
    fetchMine.mockImplementation(async (url: string) => {
      if (url.endsWith('/club-inquiry-status')) return { enabled: true };
      throw new ApiError(404, { code: 'not_found', status: 404 });
    });
    expect(await inquiryMenu(ctx)).toEqual({ open: true, attention: 0 });
  });

  it('MFA eksik yöneticide Talepler menüde, sayı sorulmaz, sayfa uyarıyı çizer (WEB-210, BE-304)', async () => {
    fetchMine.mockResolvedValue({ enabled: true, mfa_required: true });
    await expect(inquiryMenu(ctx)).resolves.toEqual({ open: true, attention: 0 });
    expect(fetchMine.mock.calls.map(([url]) => url)).toEqual([
      `/api/v1/orgs/${ctx.orgId}/club-inquiry-status`,
    ]);
    expect(await inquiriesOpen(ctx)).toBe(true);
    await expect(requireInquiries(ctx)).resolves.toEqual({ mfaRequired: true });

    // Kapalı özellikte doğrulama sorulmaz: sayfa yine bulunamadı.
    fetchMine.mockResolvedValue({ enabled: false, mfa_required: true });
    await expect(inquiryMenu(ctx)).resolves.toEqual({ open: false, attention: 0 });
    expect(await digestOf(requireInquiries(ctx))).toMatch(/404/);
  });

  it('doğrulama yalnız sayı okunurken düşmüşse Talepler durur, sayısı olmaz (WEB-203)', async () => {
    const mfa = new ApiError(403, { code: 'authz.mfa_required', status: 403 });
    fetchMine.mockImplementation(async (url: string) => {
      if (url.endsWith('/club-inquiry-status')) return { enabled: true };
      throw mfa;
    });
    await expect(inquiryMenu(ctx)).resolves.toEqual({ open: true, attention: 0 });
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
