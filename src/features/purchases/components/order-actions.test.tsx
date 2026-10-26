// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCancelOrderMockHandler,
  getCancelOrderResponseMock,
  getConfirmOrderLineMockHandler,
  getConfirmOrderLineResponseMock,
  getDisputeOrderLineMockHandler,
  getDisputeOrderLineResponseMock,
  getGetOrderLineEvidenceMockHandler,
} from '@/lib/api/generated/endpoints/orders/orders.msw';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CancelOrderAction, EvidenceDownload, LineReceiptActions } from './order-actions';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const ORDER = '0190a000-0000-7000-8000-0000000000b1';
const LINE = '0190a000-0000-7000-8000-0000000000b2';

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('sipariş eylemleri', () => {
  it('iptal gerekçe ister; gövde yalnız gerekçe, Idempotency-Key ile; sonra sayfa yenilenir', async () => {
    const calls: { body: unknown; key: string | null }[] = [];
    server.use(
      getCancelOrderMockHandler(async ({ request }) => {
        calls.push({
          body: await request.clone().json(),
          key: request.headers.get('idempotency-key'),
        });
        return getCancelOrderResponseMock({ status: 'cancelled' });
      }),
    );
    renderWithProviders(<CancelOrderAction orderId={ORDER} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Siparişi iptal et' }));
    await user.type(screen.getByLabelText('İptal gerekçesi'), 'Bütçe onayı çıkmadı');
    await user.click(screen.getByRole('button', { name: 'Evet: Siparişi iptal et' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls).toEqual([
      { body: { reason: 'Bütçe onayı çıkmadı' }, key: expect.stringMatching(/^[\w-]{8,}$/) },
    ]);
  });

  it('teslim onayı onay adımından sonra; itiraz gerekçeyle; kapanmış pencere çevrilir', async () => {
    const confirmed = vi.fn();
    server.use(
      getConfirmOrderLineMockHandler(() => (confirmed(), getConfirmOrderLineResponseMock())),
      getDisputeOrderLineMockHandler(() => getDisputeOrderLineResponseMock()),
    );
    renderWithProviders(<LineReceiptActions lineId={LINE} title="Stant alanı" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Teslimi onayla' }));
    expect(screen.getByText(/“Stant alanı” teslimi onaylansın mı/)).toBeTruthy();
    expect(confirmed).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Evet: Teslimi onayla' }));
    await vi.waitFor(() => expect(confirmed).toHaveBeenCalledTimes(1));

    server.use(
      problem('post', `/api/v1/order-lines/${LINE}/dispute`, {
        code: 'orders.dispute_window_closed',
        status: 409,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'İtiraz et' }));
    await user.type(screen.getByLabelText('İtiraz gerekçesi'), 'Logo afişte yoktu');
    await user.click(screen.getByRole('button', { name: 'Evet: İtiraz et' }));
    expect(await screen.findByText('Bu kalem için itiraz süresi doldu.')).toBeTruthy();
  });

  it('teslim kanıtı adresi yalnız tıklanınca ve önbelleksiz alınır', async () => {
    server.use(
      getGetOrderLineEvidenceMockHandler({
        url: 'https://s3.koro.example/evidence.pdf?X-Amz-Signature=x',
        expires_at: '2026-10-26T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<EvidenceDownload lineId={LINE} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Teslim kanıtını indir' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith(
        'https://s3.koro.example/evidence.pdf?X-Amz-Signature=x',
      ),
    );
    const call = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/evidence'));
    expect(call?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });
});
