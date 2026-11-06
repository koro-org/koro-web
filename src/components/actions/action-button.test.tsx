// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { apiClient } from '@/lib/api/client';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ActionButton } from './action-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const URL = '/api/v1/me/follows/x';

/** Her çağrıyı sayan 429; `retryAfter` verilirse başlıkla. */
function limited(retryAfter?: string) {
  const state = { calls: 0 };
  server.use(
    http.post(`*${URL}`, () => {
      state.calls += 1;
      return HttpResponse.json(
        {
          type: 'urn:koro:problem:rate_limited',
          title: 'rate_limited',
          status: 429,
          code: 'rate_limited',
        },
        {
          status: 429,
          headers: {
            'Content-Type': 'application/problem+json',
            ...(retryAfter ? { 'Retry-After': retryAfter } : {}),
          },
        },
      );
    }),
  );
  return state;
}

const send = () => apiClient(URL, { method: 'POST' });

describe('ActionButton 429 Retry-After (WEB-067)', () => {
  it('Go’nun süresi kadar kilit: aria-disabled + kalan süre açıklamada, ikinci tık istek atmaz, süre bitince açılır', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const state = limited('60');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithProviders(<ActionButton run={send}>Takip et</ActionButton>);
      const button = screen.getByRole('button', { name: 'Takip et' });
      await user.click(button);
      expect((await screen.findByRole('alert')).textContent).toContain('Çok fazla deneme yaptınız');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      const note = screen.getByText('1 dk sonra tekrar deneyin.');
      expect(button.getAttribute('aria-describedby')).toBe(note.id);
      await user.click(button);
      expect(state.calls).toBe(1);

      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(button.getAttribute('aria-disabled')).toBeNull();
      expect(screen.queryByText(/sonra tekrar deneyin/)).toBeNull();
      await user.click(button);
      await vi.waitFor(() => expect(state.calls).toBe(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it('saatlere çıkan bekleme (WEB-075): saat + dakika', async () => {
    limited('29100');
    const user = userEvent.setup();
    renderWithProviders(<ActionButton run={send}>Takip et</ActionButton>);
    await user.click(screen.getByRole('button', { name: 'Takip et' }));
    expect(await screen.findByText('8 sa 5 dk sonra tekrar deneyin.')).toBeTruthy();
  });

  it('başlıksız 429: bekleme yok, yalnız Go kodunun metni', async () => {
    const state = limited();
    const user = userEvent.setup();
    renderWithProviders(<ActionButton run={send}>Takip et</ActionButton>);
    const button = screen.getByRole('button', { name: 'Takip et' });
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toContain('Çok fazla deneme yaptınız');
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(screen.queryByText(/sonra tekrar deneyin/)).toBeNull();
    await user.click(button);
    await vi.waitFor(() => expect(state.calls).toBe(2));
  });
});
