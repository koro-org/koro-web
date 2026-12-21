// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  getCancelMyRegistrationMockHandler,
  getCancelMyRegistrationResponseMock,
  getGetMyTicketMockHandler,
  getGetMyTicketResponseMock,
  getReissueMyTicketMockHandler,
  getResendMyTicketMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import { qrPath } from '@/components/qr-code';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { CancelRegistration, TicketMailActions, TicketProvider, TicketStub } from './ticket-client';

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

function Ticket() {
  return (
    <TicketProvider registrationId={REG}>
      <TicketStub />
      <TicketMailActions registrationId={REG} />
    </TicketProvider>
  );
}

describe('bilet parçaları', () => {
  it('elle giriş kodunu ve QR’ı gösterir; yük metin olarak sayfaya ve sorgu önbelleğine girmez', async () => {
    server.use(getGetMyTicketMockHandler(ticket()));
    const { container, client } = renderWithProviders(<Ticket />);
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

  it('yeniden gönder: 202; bileti yenile: onay penceresinden sonra kod değişir, her tık yeni anahtar', async () => {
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
    renderWithProviders(<Ticket />);
    await screen.findByText('7KQ2M9TX');
    await user.click(screen.getByRole('button', { name: 'Bileti yeniden gönder' }));
    await vi.waitFor(() => expect(keys).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: 'Bileti yenile' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Bileti yenilemek istiyor musun?',
    });
    // Odak açılışta "Vazgeç"te (koro-design §5).
    expect(document.activeElement?.textContent).toBe('Vazgeç');
    await user.click(within(dialog).getByRole('button', { name: 'Bileti yenile' }));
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
    renderWithProviders(<Ticket />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/durumu değişmiş olabilir/);
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
  });

  it('tam ekran: QR 320 px pencerede, elle giriş kodu altında', async () => {
    server.use(getGetMyTicketMockHandler(ticket()));
    const user = userEvent.setup();
    renderWithProviders(<Ticket />);
    expect((await screen.findByRole('img', { name: 'Bilet QR kodu' })).getAttribute('width')).toBe(
      '240',
    );
    // Mandalina koçanda koyu düğme (WEB-141): birincil rengin sınıfı kalırsa hangisinin kazanacağı CSS sırasına kalır.
    const open = screen.getByRole('button', { name: 'Tam ekran aç' }).className.split(' ');
    expect(open).toContain('bg-koro-gece');
    expect(open).not.toContain('bg-primary');
    await user.click(screen.getByRole('button', { name: 'Tam ekran aç' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bilet QR kodu' });
    expect(within(dialog).getByRole('img', { name: 'Bilet QR kodu' }).getAttribute('width')).toBe(
      '320',
    );
    expect(within(dialog).getByText('7KQ2M9TX')).toBeTruthy();
  });

  it('kaydı iptal: onay penceresi, gövdesiz istek ve sayfa yenilenir', async () => {
    const bodies: unknown[] = [];
    server.use(
      getCancelMyRegistrationMockHandler(async ({ request }) => {
        bodies.push(await request.json());
        return getCancelMyRegistrationResponseMock();
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<CancelRegistration registrationId={REG} />);
    await user.click(screen.getByRole('button', { name: 'Kaydı iptal et' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Kaydını iptal etmek istiyor musun?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Kaydımı iptal et' }));
    await vi.waitFor(() => expect(bodies).toEqual([{}]));
  });
});
