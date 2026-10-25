// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';

import { useCursorPages } from './cursor-pages';
import { ApiError } from './http';

const wrapper = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider locale="tr" messages={tr} timeZone="Europe/Istanbul">
    {children}
  </NextIntlClientProvider>
);

describe('useCursorPages', () => {
  it('sonraki sayfayı imleçle ister ve ekler; imleç bitince düğme gider', async () => {
    const fetchPage = vi.fn(async (cursor: string) => ({
      status: 200,
      data: { items: [`c-${cursor}`] },
    }));
    const { result } = renderHook(
      () => useCursorPages<string>({ items: ['a', 'b'], next_cursor: 'k1' }, fetchPage),
      { wrapper },
    );
    expect(result.current.items).toEqual(['a', 'b']);
    expect(result.current.hasMore).toBe(true);
    await act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledWith('k1');
    expect(result.current.items).toEqual(['a', 'b', 'c-k1']);
    expect(result.current.hasMore).toBe(false);
  });

  it('ilk sayfa değişince (sayfa yenilendi) eklenenler sıfırlanır', async () => {
    const fetchPage = vi.fn(async () => ({ status: 200, data: { items: ['x'], next_cursor: 'k2' } }));
    let first = { items: ['a'], next_cursor: 'k1' };
    const { result, rerender } = renderHook(() => useCursorPages<string>(first, fetchPage), {
      wrapper,
    });
    await act(() => result.current.loadMore());
    expect(result.current.items).toEqual(['a', 'x']);
    first = { items: ['b'], next_cursor: 'k9' };
    rerender();
    expect(result.current.items).toEqual(['b']);
    await act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenLastCalledWith('k9');
  });

  it('hata çeviri anahtarı olarak döner', async () => {
    const fetchPage = vi.fn(async () => {
      throw new ApiError(503, { code: 'unavailable', status: 503 });
    });
    const { result } = renderHook(
      () => useCursorPages<string>({ items: [], next_cursor: 'k' }, fetchPage),
      { wrapper },
    );
    await act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.errorKey).toBe('errors.unavailable'));
    expect(result.current.hasMore).toBe(true);
  });
});
