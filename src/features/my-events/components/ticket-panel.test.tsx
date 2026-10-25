// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  getGetMyTicketMockHandler,
  getGetMyTicketResponseMock,
  getReissueMyTicketMockHandler,
  getResendMyTicketMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import { qrPath } from '@/components/qr-code';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { TicketPanel } from './ticket-panel';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const REG = '0192f0a4-2222-7000-8000-000000000002';
const SECRET = 'KORO1:N4Q7ZK2M5XWB3T6Y8C1D9F0GHA';

function ticket(over: Parameters<typeof getGetMyTicketResponseMock>[0] = {}) {
  return getGetMyTicketResponseMock({
    manual_code: '7KQ2M9TX',
    qr_payload: SECRET,
    version: 1,
    issued_at: '2026-10-03T09:12:44Z',
    ...over,
    event: {
      ...getGetMyTicketResponseMock().event,
      title: 'Veri Bilimi Atölyesi',
      starts_at: '2026-11-20T13:00:00Z',
      display_timezone: 'Europe/Istanbul',
      location_name: 'A-101',
    },
  });
}

describe('TicketPanel', () => {
  it('elle giriş kodunu ve QR’ı gösterir; yük metin olarak sayfaya ve sorgu önbelleğine girmez', async () => {
    server.use(getGetMyTicketMockHandler(ticket()));
    const { container, client } = renderWithProviders(<TicketPanel registrationId={REG} />);
    expect(await screen.findByText('7KQ2M9TX')).toBeTruthy();
    const qr = screen.getByRole('img', { name: 'Bilet QR kodu' });
    expect(qr.querySelector('path')?.getAttribute('d')).toBe(qrPath(SECRET).path);
    expect(container.innerHTML).not.toContain(SECRET);
    expect(container.querySelector('img, [style]')).toBeNull();
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain(SECRET);
  });

  it('yeniden gönder: 202 → durum; yeni bilet: onaydan sonra kod değişir, her tık yeni anahtar', async () => {
    const keys: (string | null)[] = [];
    server.use(
      getGetMyTicketMockHandler(ticket()),
      getResendMyTicketMockHandler(
        ({ request }) => void keys.push(request.headers.get('Idempotency-Key')),
      ),
      getReissueMyTicketMockHandler(({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return ticket({ manual_code: 'NEW2CODE', version: 2 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<TicketPanel registrationId={REG} />);
    await user.click(
      await screen.findByRole('button', { name: 'Bileti e-postayla yeniden gönder' }),
    );
    expect(await screen.findByText(/yeniden gönderildi/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Yeni bilet üret' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Yeni bilet üret' }));
    expect(await screen.findByText('NEW2CODE')).toBeTruthy();
    expect(screen.queryByText('7KQ2M9TX')).toBeNull();
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it('etkin bilet yoksa Go iletisi + tekrar dene', async () => {
    server.use(
      problem('get', `/api/v1/me/registrations/${REG}/ticket`, {
        status: 409,
        code: 'events.invalid_state',
      }),
    );
    renderWithProviders(<TicketPanel registrationId={REG} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/uygun durumda değil/);
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
  });
});
