import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/server';

import { formStateOf } from './form-state';

/** Taslak etkinliğin kayıt formu durumu (WEB-177, R-008 E8). Okuma taklit. */
const fetchMine = vi.fn();
vi.mock('@/features/me/server/fetch', () => ({
  fetchMine: (...args: unknown[]) => fetchMine(...args),
}));

const { loadFormState } = await import('./server/form-state');

const EVENT = '0190a000-0000-7000-8000-00000000e001';

beforeEach(() => fetchMine.mockReset());

describe('kayıt formu durumu', () => {
  it('güncel sürüm numarası yayımlanmış sürümdür; yoksa hiç yayımlanmamış', () => {
    expect(formStateOf({ current_version_no: 3 })).toEqual({ kind: 'published', version: 3 });
    expect(formStateOf({})).toEqual({ kind: 'none' });
  });

  it('taslak okunur; Go hatası "sürüm yok" değil "bilinmiyor" olur', async () => {
    fetchMine.mockResolvedValueOnce({ current_version_no: 2 });
    expect(await loadFormState(EVENT)).toEqual({ kind: 'published', version: 2 });
    expect(String(fetchMine.mock.calls[0]![0])).toBe(`/api/v1/events/${EVENT}/form/draft`);

    fetchMine.mockRejectedValueOnce(new ApiError(500, null));
    expect(await loadFormState(EVENT)).toEqual({ kind: 'unknown' });
  });
});
