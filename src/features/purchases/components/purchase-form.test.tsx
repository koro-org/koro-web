// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { getCreateOrderMockHandler } from '@/lib/api/generated/endpoints/orders/orders.msw';
import type { OrderDTO } from '@/lib/api/generated/model';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { PurchaseForm } from './purchase-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const OFFERING = '0190a000-0000-7000-8000-0000000000f1';
const PARTY = '0190a000-0000-7000-8000-0000000000a1';

const order = (over: Partial<OrderDTO>): OrderDTO => ({
  order_id: '0190a000-0000-7000-8000-0000000000b1',
  order_no: 'KR-2026-000123',
  view: 'buyer',
  status: 'awaiting_payment',
  currency: 'TRY',
  placed_at: '2026-10-26T09:00:00Z',
  expires_at: '2026-10-29T09:00:00Z',
  payable_amount: 1416000,
  lines: [],
  ...over,
});

const plain = (s: string | null) => (s ?? '').replace(/\s/g, ' ');

describe('PurchaseForm (createOrder)', () => {
  it('yalnız teklif, adet ve fatura bilgisi gider; tutar Go’dan, Idempotency-Key ile', async () => {
    const bodies: unknown[] = [];
    const keys: (string | null)[] = [];
    server.use(
      getCreateOrderMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        keys.push(request.headers.get('idempotency-key'));
        return { orders: [order({})] };
      }),
    );
    renderWithProviders(
      <PurchaseForm
        orgId={ORG}
        offeringId={OFFERING}
        parties={[{ partyId: PARTY, title: 'Örnek Yazılım A.Ş.' }]}
        perBuyerLimit={3}
      />,
    );
    const user = userEvent.setup();
    const quantity = screen.getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('heading', { name: 'Sipariş verildi' })).toBeTruthy();
    expect(bodies).toEqual([
      { buyer_party_id: PARTY, lines: [{ offering_id: OFFERING, quantity: 2 }] },
    ]);
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    // Go'nun ödenecek tutarı biçimlenir (istemci hesaplamaz) ve ödeme talimatına bağlantı verilir.
    expect(plain(screen.getByText(/KR-2026-000123/).closest('p')!.textContent)).toContain(
      '₺14.160,00',
    );
    expect(screen.getByRole('link', { name: 'Ödeme talimatını gör' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/siparisler/${order({}).order_id}/odeme`,
    );
  });

  it('ağ hatasından sonra yeniden deneme aynı anahtarı taşır (çift sipariş yok)', async () => {
    const keys: (string | null)[] = [];
    let first = true;
    server.use(
      http.post('*/api/v1/orgs/:orgId/orders', ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        if (first) {
          first = false;
          return HttpResponse.error();
        }
        return HttpResponse.json({ orders: [order({}), order({ order_no: 'KR-2026-000124' })] });
      }),
    );
    renderWithProviders(
      <PurchaseForm
        orgId={ORG}
        offeringId={OFFERING}
        parties={[{ partyId: PARTY, title: 'Örnek Yazılım A.Ş.' }]}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('heading', { name: '2 sipariş verildi' })).toBeTruthy();
    expect(screen.getByText(/ayrı siparişler oluştu/)).toBeTruthy();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('doğrulanmış fatura bilgisi yoksa yönlendirir; seçim olmadan istek gitmez', async () => {
    const sent = vi.fn();
    server.use(getCreateOrderMockHandler(() => (sent(), { orders: [] })));
    renderWithProviders(<PurchaseForm orgId={ORG} offeringId={OFFERING} parties={[]} />);
    expect(screen.getByRole('link', { name: 'Fatura bilgilerine git' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/yasal`,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it('Go’nun reddi çevrilir (fatura bilgisi doğrulanmamış)', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/orders', {
        code: 'orders.buyer_party_required',
        status: 422,
      }),
    );
    renderWithProviders(
      <PurchaseForm
        orgId={ORG}
        offeringId={OFFERING}
        parties={[{ partyId: PARTY, title: 'Örnek Yazılım A.Ş.' }]}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(
      await screen.findByText('Sipariş için şirketin doğrulanmış bir fatura bilgisi gerekir.'),
    ).toBeTruthy();
  });
});
