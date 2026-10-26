// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getGetOfferingMockHandler } from '@/lib/api/generated/endpoints/catalog/catalog.msw';
import { getCreateOrderMockHandler } from '@/lib/api/generated/endpoints/orders/orders.msw';
import type { OfferingDTO, OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { cartStore } from '../cart/store';
import { CartCheckout } from './cart-checkout';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const PARTY = '0190a000-0000-7000-8000-0000000000a1';
const STAND = '0190a000-0000-7000-8000-0000000000f1';
const WORKSHOP = '0190a000-0000-7000-8000-0000000000f2';
const PARTIES = [{ partyId: PARTY, title: 'Örnek Yazılım A.Ş.' }];

const offering = (over: Partial<OfferingDTO> & Pick<OfferingDTO, 'offering_id' | 'title'>) =>
  ({
    currency: 'TRY',
    deliverables: [],
    quantity_remaining: null,
    seller: { kind: 'club', name: 'Bilgisayar Kulübü', org_id: ORG },
    service: {
      category: 'stand',
      code: 'stand',
      fulfillment_type: 'event_bound',
      name: 'Stant',
      service_id: STAND,
    },
    status: 'active',
    unit_price_amount: 100000,
    vat_rate_bp: 2000,
    ...over,
  }) satisfies OfferingDTO;

const OFFERINGS: Record<string, OfferingDTO> = {
  [STAND]: offering({
    offering_id: STAND,
    title: 'Kariyer günü standı',
    quantity_remaining: 5,
    per_buyer_limit: 2,
  }),
  [WORKSHOP]: offering({
    offering_id: WORKSHOP,
    title: 'Atölye paketi',
    seller: { kind: 'platform', name: 'Koro', org_id: ORG },
    unit_price_amount: 250000,
    vat_rate_bp: 1000,
    buyer_fee_amount: 6000,
  }),
};

const orderLine = (offeringId: string, quantity: number): OrderLineDTO => ({
  buyer_fee_amount: 0,
  deliverables: [],
  fulfillment_status: 'pending',
  gross_amount: 0,
  has_fulfillment_evidence: false,
  line_id: `${offeringId.slice(0, -2)}11`,
  net_amount: 0,
  offering_id: offeringId,
  payable_amount: 0,
  quantity,
  seller: { name: 'Satıcı', org_id: ORG },
  title_snapshot: OFFERINGS[offeringId]!.title,
  unit_price_amount: 0,
  vat_amount: 0,
  vat_rate_bp: 0,
  vat_withheld_amount: 0,
});

const order = (over: Partial<OrderDTO> & Pick<OrderDTO, 'order_id' | 'order_no'>): OrderDTO => ({
  view: 'buyer',
  status: 'awaiting_payment',
  currency: 'TRY',
  placed_at: '2026-10-26T09:00:00Z',
  expires_at: '2026-10-29T09:00:00Z',
  lines: [],
  ...over,
});

const ORDER_A = order({
  order_id: '0190a000-0000-7000-8000-0000000000b1',
  order_no: 'KR-2026-000201',
  model_code: 'A',
  payable_amount: 120000,
  koro_collect_amount: 120000,
  direct_to_payee_amount: 0,
  lines: [orderLine(STAND, 1)],
});
const ORDER_C = order({
  order_id: '0190a000-0000-7000-8000-0000000000b2',
  order_no: 'KR-2026-000202',
  model_code: 'C',
  payable_amount: 831000,
  koro_collect_amount: 81000,
  direct_to_payee_amount: 750000,
  lines: [orderLine(WORKSHOP, 3)],
});

const plain = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

function offeringsHandler() {
  return getGetOfferingMockHandler(({ params }) => OFFERINGS[params.offeringId as string]!);
}

function fillCart(...ids: string[]) {
  for (const id of ids) {
    cartStore.put(ORG, { offeringId: id, quantity: '1', title: OFFERINGS[id]!.title });
  }
}

const line = (title: string) => screen.getByRole('article', { name: title });

afterEach(() => cartStore.clear(ORG));

describe('CartCheckout (createOrder, çok kalemli sepet)', () => {
  it('bütün satırlar tek istekle; satırda yalnız Go’nun birim fiyatı, toplam yok; tutarlar yanıttan', async () => {
    const bodies: unknown[] = [];
    const keys: (string | null)[] = [];
    server.use(
      offeringsHandler(),
      getCreateOrderMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        keys.push(request.headers.get('idempotency-key'));
        return { orders: [ORDER_A, ORDER_C] };
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    const user = userEvent.setup();

    expect(screen.getByRole('heading', { name: 'Sepette 2 kalem (en çok 20)' })).toBeTruthy();
    expect(
      await within(line('Kariyer günü standı')).findByText(/Birim fiyat ₺1\.000,00 \+ KDV/),
    ).toBeTruthy();
    expect(await within(line('Atölye paketi')).findByText(/₺60,00/)).toBeTruthy();
    expect(within(line('Kariyer günü standı')).getByText('5 adet kaldı')).toBeTruthy();
    expect(
      within(line('Kariyer günü standı')).getByText('Şirket başına en çok 2 adet.'),
    ).toBeTruthy();
    // Ekrandaki tutarlar yalnız Go'nun birim fiyatları ve birim başına ücret tahmini: satır tutarı ya da toplam yok.
    expect(plain(document.body.textContent).match(/₺[\d.,]+/g)).toEqual([
      '₺1.000,00',
      '₺2.500,00',
      '₺60,00',
    ]);

    const quantity = within(line('Atölye paketi')).getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '3');
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));

    expect(await screen.findByRole('heading', { name: '2 sipariş verildi' })).toBeTruthy();
    expect(bodies).toEqual([
      {
        buyer_party_id: PARTY,
        lines: [
          { offering_id: STAND, quantity: 1 },
          { offering_id: WORKSHOP, quantity: 3 },
        ],
      },
    ]);
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,}$/);

    const a = screen.getByRole('article', { name: 'Sipariş KR-2026-000201' });
    expect(plain(a.textContent)).toContain('Ödenecek₺1.200,00');
    expect(plain(a.textContent)).toContain('Koro hesabına₺1.200,00');
    expect(plain(a.textContent)).not.toContain('Satıcıya doğrudan');
    expect(within(a).getByText(/Tek havale/)).toBeTruthy();
    expect(within(a).getByText('Kariyer günü standı: 1 adet')).toBeTruthy();
    const c = screen.getByRole('article', { name: 'Sipariş KR-2026-000202' });
    expect(plain(c.textContent)).toContain('Ödenecek₺8.310,00');
    expect(plain(c.textContent)).toContain('Koro hesabına₺810,00');
    expect(plain(c.textContent)).toContain('Satıcıya doğrudan₺7.500,00');
    expect(within(c).getByText(/Satıcılara doğrudan havale/)).toBeTruthy();
    expect(within(c).getByRole('link', { name: 'Ödeme talimatını gör' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/siparisler/${ORDER_C.order_id}/odeme`,
    );
    expect(screen.getByText(/ayrı siparişler oluştu/)).toBeTruthy();
    // Verilen sepet boşalır.
    expect(cartStore.read(ORG).lines).toEqual([]);
  });

  it('reddedilen kalem satırında gösterilir; kalem çıkarılınca yeni anahtarla kalanlar gider', async () => {
    const bodies: unknown[] = [];
    const keys: (string | null)[] = [];
    let first = true;
    server.use(
      offeringsHandler(),
      http.post('*/api/v1/orgs/:orgId/orders', async ({ request }) => {
        bodies.push(await request.clone().json());
        keys.push(request.headers.get('idempotency-key'));
        if (first) {
          first = false;
          return HttpResponse.json(
            {
              type: 'urn:koro:problem:catalog.sold_out',
              title: 'sold out',
              status: 409,
              code: 'catalog.sold_out',
              errors: [{ location: 'body.lines[1].offering_id', message: 'sold out' }],
            },
            { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
          );
        }
        return HttpResponse.json({ orders: [ORDER_A] }, { status: 201 });
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));

    const summary = await screen.findByRole('alert');
    const link = within(summary).getByRole('link', {
      name: 'Atölye paketi: Yeterli stok kalmadı.',
    });
    expect(link.getAttribute('href')).toBe('#cart-lines-1');
    expect(within(line('Atölye paketi')).getByText('Yeterli stok kalmadı.')).toBeTruthy();
    expect(within(line('Atölye paketi')).getByLabelText('Adet').id).toBe('cart-lines-1');
    expect(within(line('Kariyer günü standı')).queryByText('Yeterli stok kalmadı.')).toBeNull();

    await user.click(within(line('Atölye paketi')).getByRole('button', { name: 'Sepetten çıkar' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Yeterli stok kalmadı.')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('heading', { name: 'Sipariş verildi' })).toBeTruthy();
    expect(bodies[1]).toEqual({
      buyer_party_id: PARTY,
      lines: [{ offering_id: STAND, quantity: 1 }],
    });
    // Sepet değişti: yeni anahtar (Go reddedilen denemenin anahtarını zaten serbest bırakır, BE-131).
    expect(keys[1]).not.toBe(keys[0]);
  });

  it('yanıtsız deneme uyarılır; sepet değişmeden yeniden deneme aynı anahtarı taşır (çift sipariş yok)', async () => {
    const keys: (string | null)[] = [];
    let first = true;
    server.use(
      offeringsHandler(),
      http.post('*/api/v1/orgs/:orgId/orders', ({ request }) => {
        keys.push(request.headers.get('idempotency-key'));
        if (first) {
          first = false;
          return HttpResponse.error();
        }
        return HttpResponse.json({ orders: [ORDER_A, ORDER_C] }, { status: 201 });
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/sipariş oluşmuş olabilir/)).toBeTruthy();
    // Sepet duruyor (sipariş bilinmiyor).
    expect(cartStore.read(ORG).lines).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(await screen.findByRole('heading', { name: '2 sipariş verildi' })).toBeTruthy();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('geçersiz adet istek göndermez ve satırda gösterilir', async () => {
    const sent = vi.fn();
    server.use(
      offeringsHandler(),
      getCreateOrderMockHandler(() => (sent(), { orders: [] })),
    );
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    const user = userEvent.setup();
    const quantity = within(line('Kariyer günü standı')).getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '0');
    expect(cartStore.read(ORG).lines[0]?.quantity).toBe('0');
    await user.click(screen.getByRole('button', { name: 'Sipariş ver' }));
    const summary = await screen.findByRole('alert');
    expect(
      within(summary).getByRole('link', { name: /^Kariyer günü standı: Geçerli bir adet yaz/ }),
    ).toBeTruthy();
    expect(quantity.getAttribute('aria-invalid')).toBe('true');
    expect(sent).not.toHaveBeenCalled();
  });

  it('Go’nun genel reddi form düzeyinde (fatura bilgisi doğrulanmamış)', async () => {
    server.use(
      offeringsHandler(),
      problem('post', '/api/v1/orgs/:orgId/orders', {
        code: 'orders.buyer_party_required',
        status: 422,
      }),
    );
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sipariş ver' }));
    expect(
      await screen.findByText('Sipariş için şirketin doğrulanmış bir fatura bilgisi gerekir.'),
    ).toBeTruthy();
    expect(screen.queryByText(/sipariş oluşmuş olabilir/)).toBeNull();
  });

  it('boş sepet kataloğa, fatura bilgisi yoksa fatura bilgilerine yönlendirir; okunamayan teklif işaretlenir', async () => {
    const view = renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />);
    expect(screen.getByText(/Sepetin boş/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Teklif kataloğuna git' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/teklifler`,
    );
    view.unmount();

    server.use(problem('get', '/api/v1/offerings/:offeringId', { code: 'not_found', status: 404 }));
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} parties={[]} />);
    expect(screen.getByRole('link', { name: 'Fatura bilgilerine git' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/yasal`,
    );
    expect(await screen.findByText(/artık görüntülenemiyor/)).toBeTruthy();
  });

  it('İngilizce', async () => {
    server.use(offeringsHandler());
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} parties={PARTIES} />, { locale: 'en' });
    expect(screen.getByRole('heading', { name: '1 item in the cart (at most 20)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Place order' })).toBeTruthy();
    expect(screen.getByText(/kept in this tab only/)).toBeTruthy();
    expect(await screen.findByText(/Unit price ₺1\.000,00 \+ VAT/)).toBeTruthy();
  });
});
