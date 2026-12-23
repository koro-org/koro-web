// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateOrderMockHandler,
  getQuoteOrderMockHandler,
} from '@/lib/api/generated/endpoints/orders/orders.msw';
import type {
  CreateOrderInputBody,
  OfferingDTO,
  OrderDTO,
  OrderLineDTO,
  OrderQuoteDTO,
  OrderQuoteLineDTO,
  QuoteOrderOutputBody,
} from '@/lib/api/generated/model';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { cartStore } from '../cart/store';
import { CartCheckout } from './cart-checkout';
import { CartQuoteSection } from './cart-quote';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const USER = '0190a000-0000-7000-8000-0000000000a1';
const OWNER = { orgId: ORG, userId: USER };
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

/**
 * Go'nun önizlemesi (BE-136) yerine sabit tablo: kalem ve sipariş tutarları testte yazılıdır (tarayıcı hesaplamaz;
 * ekrandaki her tutar bu yanıttan gelmeli). STAND Model A, WORKSHOP Model C (alıcı ücretli).
 */
const QUOTE_LINES: Record<string, Record<number, Omit<OrderQuoteLineDTO, 'quantity'>>> = {
  [STAND]: {
    1: quoteLine(STAND, { unit: 100000, net: 100000, vat: 20000, rate: 2000, fee: 0, pay: 120000 }),
    2: quoteLine(STAND, { unit: 100000, net: 200000, vat: 40000, rate: 2000, fee: 0, pay: 240000 }),
  },
  [WORKSHOP]: {
    1: quoteLine(WORKSHOP, {
      unit: 250000,
      net: 250000,
      vat: 25000,
      rate: 1000,
      fee: 6000,
      pay: 281000,
    }),
    3: quoteLine(WORKSHOP, {
      unit: 250000,
      net: 750000,
      vat: 75000,
      rate: 1000,
      fee: 18000,
      pay: 843000,
    }),
  },
};

function quoteLine(
  offeringId: string,
  a: { unit: number; net: number; vat: number; rate: number; fee: number; pay: number },
): Omit<OrderQuoteLineDTO, 'quantity'> {
  const o = OFFERINGS[offeringId]!;
  return {
    offering_id: offeringId,
    title_snapshot: o.title,
    deliverables: [],
    seller: { org_id: ORG, name: o.seller.name },
    unit_price_amount: a.unit,
    net_amount: a.net,
    vat_rate_bp: a.rate,
    vat_amount: a.vat,
    vat_withheld_amount: 0,
    gross_amount: a.net + a.vat,
    buyer_fee_amount: a.fee,
    payable_amount: a.pay,
  };
}

function draftOrder(model: 'A' | 'C', line: OrderQuoteLineDTO): OrderQuoteDTO {
  return {
    model_code: model,
    currency: 'TRY',
    subtotal_amount: line.net_amount,
    vat_amount: line.vat_amount,
    vat_withheld_amount: line.vat_withheld_amount,
    buyer_fee_amount: line.buyer_fee_amount,
    total_amount: line.payable_amount,
    payable_amount: line.payable_amount,
    koro_collect_amount: model === 'A' ? line.payable_amount : line.buyer_fee_amount,
    direct_to_payee_amount: model === 'A' ? 0 : line.gross_amount,
    lines: [line],
  };
}

/** Sepetin önizleme yanıtı: kalemler modele göre (STAND → A, WORKSHOP → C), toplamlar tabloda. */
function quoteOf(body: CreateOrderInputBody): OrderQuoteDTO[] {
  return body.lines.map((l) =>
    draftOrder(l.offering_id === STAND ? 'A' : 'C', {
      ...QUOTE_LINES[l.offering_id]![l.quantity]!,
      quantity: l.quantity,
    }),
  );
}

/** Önizleme ucu; gövdeleri `bodies`'e yazar. */
function quoteHandler(bodies: unknown[] = []) {
  return getQuoteOrderMockHandler(async ({ request }) => {
    const body = (await request.clone().json()) as CreateOrderInputBody;
    bodies.push(body);
    return { orders: quoteOf(body) };
  });
}

/** Önizleme gecikmesi (800 ms) + istek: varsayılan 1 sn bekleme yetmez. */
const LATER = { timeout: 3000 };

function fillCart(...ids: string[]) {
  for (const id of ids) {
    cartStore.put(OWNER, { offeringId: id, quantity: '1', title: OFFERINGS[id]!.title });
  }
}

/** Sepet tablosunun satırı (teklif bağlantısından). */
const line = (title: string) => screen.getByRole('link', { name: title }).closest('tr')!;
/** Verilen siparişin kartı (`order_no` kartın tanım listesinde). */
const placedCard = (no: string) =>
  screen.getAllByRole('region').find((region) => region.textContent?.includes(no))!;

afterEach(() => cartStore.clear(OWNER));

describe('CartCheckout (quoteOrder önizlemesi + createOrder, çok kalemli sepet)', () => {
  it('adet değişince eski toplam hemen kalkar, 126 + 300 ve 252 + 300 için yeni önizleme gelir', async () => {
    server.use(
      getQuoteOrderMockHandler(async ({ request }) => {
        const body = (await request.clone().json()) as CreateOrderInputBody;
        const double = body.lines[0]!.quantity === 2;
        const stand = double
          ? { unit: 10000, net: 20000, vat: 4000, rate: 2000, fee: 1200, pay: 25200 }
          : { unit: 10000, net: 10000, vat: 2000, rate: 2000, fee: 600, pay: 12600 };
        const workshop = { unit: 25000, net: 25000, vat: 5000, rate: 2000, fee: 0, pay: 30000 };
        return {
          estimated_totals: [{ currency: 'TRY', payable_amount: double ? 55200 : 42600 }],
          orders: [
            draftOrder('C', { ...quoteLine(STAND, stand), quantity: body.lines[0]!.quantity }),
            draftOrder('A', { ...quoteLine(WORKSHOP, workshop), quantity: 1 }),
          ],
        };
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    expect(screen.queryByText(/Tahmini toplam/)).toBeNull();
    expect(await screen.findByText('Tahmini toplam ₺426,00', {}, LATER)).toBeTruthy();
    expect(screen.getByText('2 ayrı sipariş')).toBeTruthy();
    expect(screen.getByRole('button', { name: '2 siparişi ver' })).toBeTruthy();
    const draft = (n: number) =>
      plain(screen.getByRole('article', { name: `Taslak sipariş ${n}` }).textContent);
    expect(draft(1)).toContain('Ödenecek₺126,00');
    expect(draft(2)).toContain('Ödenecek₺300,00');
    const quantity = within(line('Kariyer günü standı')).getByLabelText('Adet');
    await user.clear(quantity);
    expect(screen.queryByText(/Tahmini toplam/)).toBeNull();
    await user.type(quantity, '2');
    expect(screen.getByText('Tutarlar hesaplanıyor…')).toBeTruthy();
    expect(screen.queryByText(/Tahmini toplam/)).toBeNull();
    expect(screen.queryByRole('button', { name: '2 siparişi ver' })).toBeNull();
    expect(await screen.findByText('Tahmini toplam ₺552,00', {}, LATER)).toBeTruthy();
    expect(draft(1)).toContain('Ödenecek₺252,00');
    expect(draft(1)).toContain('Koro hesabına₺12,00');
    expect(draft(1)).toContain('Satıcıya doğrudan₺240,00');
    expect(draft(2)).toContain('Ödenecek₺300,00');
    expect(screen.getByRole('button', { name: '2 siparişi ver' })).toBeTruthy();
    expect(screen.getByText(/kendi havale bilgileri ve referans koduyla ayrı öde/)).toBeTruthy();
  });

  it('iki kalemi tek siparişte toplayan yanıtta düğme tekildir, toplam yanıtın alanından gelir', async () => {
    const [a, c] = quoteOf({
      buyer_party_id: PARTY,
      lines: [
        { offering_id: STAND, quantity: 1 },
        { offering_id: WORKSHOP, quantity: 1 },
      ],
    });
    server.use(
      getQuoteOrderMockHandler({
        orders: [
          {
            ...a!,
            lines: [...a!.lines, ...c!.lines],
            subtotal_amount: 350000,
            vat_amount: 45000,
            buyer_fee_amount: 6000,
            payable_amount: 401000,
            total_amount: 401000,
            koro_collect_amount: 401000,
          },
        ],
        estimated_totals: [{ currency: 'TRY', payable_amount: 401000 }],
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    expect(await screen.findByText('Tahmini toplam ₺4.010,00', {}, LATER)).toBeTruthy();
    expect(screen.getByText('1 sipariş')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Siparişi ver' })).toBeTruthy();
    expect(screen.queryByText(/referans koduna göre/)).toBeNull();
  });

  it('farklı para birimleri ayrı gösterilir, eksik veya güvensiz tutardan toplam üretilmez', () => {
    const [a, c] = quoteOf({
      buyer_party_id: PARTY,
      lines: [
        { offering_id: STAND, quantity: 1 },
        { offering_id: WORKSHOP, quantity: 1 },
      ],
    });
    const display = (totals: QuoteOrderOutputBody['estimated_totals']) =>
      renderWithProviders(
        <CartQuoteSection
          quote={{
            preview: { orders: [a!, { ...c!, currency: 'USD' }], estimated_totals: totals },
            pending: false,
            summaries: new Map(),
            retry: vi.fn(),
          }}
        />,
        { locale: 'en' },
      );
    const tryTotal = { currency: 'TRY', payable_amount: 120000 };
    const usdTotal = { currency: 'USD', payable_amount: 281000 };
    const view = display([tryTotal, usdTotal]);
    expect(screen.getByText('2 separate orders')).toBeTruthy();
    expect(screen.getByText('Estimated total ₺1.200,00')).toBeTruthy();
    expect(screen.getByText('Estimated total $2.810,00')).toBeTruthy();
    view.unmount();
    for (const totals of [
      undefined,
      [tryTotal],
      [tryTotal, tryTotal],
      [tryTotal, { ...usdTotal, payable_amount: Number.MAX_SAFE_INTEGER + 1 }],
    ]) {
      const missing = display(totals);
      expect(screen.getByText(/The estimated total is unavailable/)).toBeTruthy();
      expect(screen.queryByText(/^Estimated total /)).toBeNull();
      expect(screen.getAllByRole('article')).toHaveLength(2);
      missing.unmount();
    }
  });

  it('önizleme Go’dan: tek istek, taslak sipariş kartları ve kalem tutarları yanıttan; satır başına getOffering yok', async () => {
    const quotes: unknown[] = [];
    const offeringReads = vi.fn();
    const bodies: unknown[] = [];
    const keys: (string | null)[] = [];
    server.use(
      quoteHandler(quotes),
      http.get('*/api/v1/offerings/:offeringId', () => {
        offeringReads();
        return HttpResponse.json({});
      }),
      getCreateOrderMockHandler(async ({ request }) => {
        bodies.push(await request.clone().json());
        keys.push(request.headers.get('idempotency-key'));
        return { orders: [ORDER_A, ORDER_C] };
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();

    expect(screen.getByRole('heading', { name: 'Sepetindeki paketler' })).toBeTruthy();
    expect(screen.getByText(/stok sipariş anında kesinleşir/)).toBeTruthy();
    expect(screen.getByText('Tutarlar hesaplanıyor…')).toBeTruthy();
    const draftA = await screen.findByRole('article', { name: 'Taslak sipariş 1' }, LATER);
    expect(quotes).toEqual([
      {
        buyer_party_id: PARTY,
        lines: [
          { offering_id: STAND, quantity: 1 },
          { offering_id: WORKSHOP, quantity: 1 },
        ],
      },
    ]);
    expect(offeringReads).not.toHaveBeenCalled();
    expect(plain(draftA.textContent)).toContain('Ödenecek₺1.200,00');
    expect(plain(draftA.textContent)).toContain('Koro hesabına₺1.200,00');
    expect(within(draftA).getByText('Ödeme modeli: Koro üzerinden')).toBeTruthy();
    // Kalemin hangi taslağa düştüğü yazar; adet yalnız tabloda.
    expect(within(draftA).getByText('Kariyer günü standı')).toBeTruthy();
    expect(draftA.textContent).not.toContain('adet');
    // Ödenecekle aynı "Toplam" ikinci kez yazılmaz.
    expect(within(draftA).queryByText('Toplam')).toBeNull();
    const draftC = screen.getByRole('article', { name: 'Taslak sipariş 2' });
    expect(plain(draftC.textContent)).toContain('Koro hizmet bedeli₺60,00');
    expect(plain(draftC.textContent)).toContain('Ödenecek₺2.810,00');
    expect(plain(draftC.textContent)).toContain('Koro hesabına₺60,00');
    expect(plain(draftC.textContent)).toContain('Satıcıya doğrudan₺2.750,00');
    expect(screen.getByText('2 ayrı sipariş')).toBeTruthy();
    const stand = line('Kariyer günü standı');
    expect(within(stand).getByText('Bilgisayar Kulübü')).toBeTruthy();
    expect(plain(stand.textContent)).toContain('₺1.000,00+ %20 KDV');
    expect(within(stand).getByText('Tutar dökümü').tagName).toBe('SUMMARY');
    expect(plain(stand.textContent)).toContain('KDV₺200,00 (%20)');
    expect(plain(stand.textContent)).toContain('Ödenecek₺1.200,00');
    expect(plain(line('Atölye paketi').textContent)).toContain('Koro hizmet bedeli₺60,00');

    // Adet değişince eski tutarlar kalkar; yazma bitince tek yeni önizleme (ara değer '' istek göndermez).
    const quantity = within(line('Atölye paketi')).getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '3');
    expect(screen.queryByRole('article', { name: 'Taslak sipariş 1' })).toBeNull();
    expect(plain(line('Atölye paketi').textContent)).not.toContain('Ödenecek');
    // Teklif özeti (satıcı, birim fiyat) son önizlemeden satırda kalır.
    expect(plain(line('Atölye paketi').textContent)).toContain('₺2.500,00+ %10 KDV');
    await waitFor(
      () => expect(plain(line('Atölye paketi').textContent)).toContain('Ödenecek₺8.430,00'),
      LATER,
    );
    expect(quotes).toHaveLength(2);
    expect(quotes[1]).toEqual({
      buyer_party_id: PARTY,
      lines: [
        { offering_id: STAND, quantity: 1 },
        { offering_id: WORKSHOP, quantity: 3 },
      ],
    });
    expect(plain(screen.getByRole('article', { name: 'Taslak sipariş 2' }).textContent)).toContain(
      'Satıcıya doğrudan₺8.250,00',
    );

    await user.click(screen.getByRole('button', { name: '2 siparişi ver' }));
    expect(await screen.findByRole('heading', { name: '2 siparişin oluştu' })).toBeTruthy();
    expect(bodies).toEqual([quotes[1]]);
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    // Önizleme gövdesi Idempotency-Key taşımaz; sipariş sonrası yeni önizleme yok.
    expect(quotes).toHaveLength(2);

    const a = placedCard('KR-2026-000201');
    expect(plain(a.textContent)).toContain('Ödenecek₺1.200,00');
    expect(plain(a.textContent)).not.toContain('Satıcıya doğrudan');
    const c = placedCard('KR-2026-000202');
    expect(plain(c.textContent)).toContain('Satıcıya doğrudan₺7.500,00');
    expect(
      within(c).getByRole('link', { name: 'Havale bilgilerini gör' }).getAttribute('href'),
    ).toBe(`/sirket/${ORG}/siparisler/${ORDER_C.order_id}/odeme`);
    expect(cartStore.read(OWNER).lines).toEqual([]);
  });

  it('önizleme isteği yalnız değişince: aynı sepete dönmek yeniden istemez, hızlı değişiklikler tek istek', async () => {
    const quotes: unknown[] = [];
    server.use(quoteHandler(quotes));
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    await screen.findByRole('article', { name: 'Taslak sipariş 1' }, LATER);
    expect(quotes).toHaveLength(1);
    const quantity = within(line('Kariyer günü standı')).getByLabelText('Adet');
    // 1 → 2 → 1, bekleme süresi dolmadan: istek yok (son gövde zaten yanıtlandı).
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.clear(quantity);
    await user.type(quantity, '1');
    expect(await screen.findByRole('article', { name: 'Taslak sipariş 1' })).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(quotes).toHaveLength(1);
    // 1 → 2: tek yeni istek.
    await user.clear(quantity);
    await user.type(quantity, '2');
    await waitFor(
      () =>
        expect(
          plain(screen.getByRole('article', { name: 'Taslak sipariş 1' }).textContent),
        ).toContain('Ödenecek₺2.400,00'),
      LATER,
    );
    expect(quotes).toHaveLength(2);
    // Tek kalemde satırın dökümü önizleme kartıyla aynı olurdu: yalnız birim fiyat ve KDV oranı.
    expect(screen.queryByText('Tutar dökümü')).toBeNull();
    expect(plain(line('Kariyer günü standı').textContent)).toContain('₺1.000,00+ %20 KDV');
  });

  it('fatura bilgisi seçilmeden ya da adet geçersizken önizleme istenmez', async () => {
    const quotes: unknown[] = [];
    server.use(quoteHandler(quotes));
    fillCart(STAND);
    renderWithProviders(
      <CartCheckout
        orgId={ORG}
        userId={USER}
        parties={[...PARTIES, { partyId: '0190a000-0000-7000-8000-0000000000a2', title: 'Şube' }]}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('Tutarları görmek için fatura bilgisini seç.')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(quotes).toHaveLength(0);

    await user.selectOptions(screen.getByLabelText('Alıcı'), PARTY);
    await screen.findByRole('article', { name: 'Taslak sipariş 1' }, LATER);
    expect(quotes).toHaveLength(1);

    const quantity = within(line('Kariyer günü standı')).getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '0');
    expect(screen.getByText('Tutarları görmek için adetleri düzelt.')).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Taslak sipariş 1' })).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(quotes).toHaveLength(1);
  });

  it('önizlemenin kalem reddi aynı satırda; kalem çıkarılınca kalanların önizlemesi', async () => {
    const quotes: CreateOrderInputBody[] = [];
    server.use(
      http.post('*/api/v1/orgs/:orgId/orders/quote', async ({ request }) => {
        const body = (await request.clone().json()) as CreateOrderInputBody;
        quotes.push(body);
        if (body.lines.some((l) => l.offering_id === WORKSHOP)) {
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
        return HttpResponse.json({ orders: quoteOf(body) });
      }),
    );
    fillCart(STAND, WORKSHOP);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();

    expect(
      await within(line('Atölye paketi')).findByText('Yeterli stok kalmadı.', {}, LATER),
    ).toBeTruthy();
    expect(within(line('Atölye paketi')).getByLabelText('Adet').getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(within(line('Kariyer günü standı')).queryByText('Yeterli stok kalmadı.')).toBeNull();
    expect(screen.getByText(/satırdaki uyarıya bak/)).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Taslak sipariş 1' })).toBeNull();
    // Önizleme reddi sipariş formunun hata özeti değildir.
    expect(screen.queryByRole('alert')).toBeNull();

    await user.click(within(line('Atölye paketi')).getByRole('button', { name: 'Sepetten çıkar' }));
    expect(screen.queryByText('Yeterli stok kalmadı.')).toBeNull();
    await screen.findByRole('article', { name: 'Taslak sipariş 1' }, LATER);
    expect(quotes.map((q) => q.lines.length)).toEqual([2, 1]);
  });

  it('oran sınırı (429): ileti ve yalnız düğmeyle yeniden hesaplama', async () => {
    let calls = 0;
    server.use(
      http.post('*/api/v1/orgs/:orgId/orders/quote', async ({ request }) => {
        calls++;
        if (calls === 1) {
          return HttpResponse.json(
            {
              type: 'urn:koro:problem:rate_limited',
              title: 'rate',
              status: 429,
              code: 'rate_limited',
            },
            { status: 429, headers: { 'Content-Type': 'application/problem+json' } },
          );
        }
        return HttpResponse.json({
          orders: quoteOf((await request.clone().json()) as CreateOrderInputBody),
        });
      }),
    );
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    expect(await screen.findByText(/Çok fazla deneme yaptın/, {}, LATER)).toBeTruthy();
    expect(screen.queryByText(/Tahmini toplam/)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(calls).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Önizlemeyi yenile' }));
    await screen.findByRole('article', { name: 'Taslak sipariş 1' }, LATER);
    expect(calls).toBe(2);
  });

  it('sipariş reddi satırında gösterilir; kalem çıkarılınca yeni anahtarla kalanlar gider', async () => {
    const bodies: unknown[] = [];
    const keys: (string | null)[] = [];
    let first = true;
    server.use(
      quoteHandler(),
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
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Siparişi ver' }));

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

    await user.click(screen.getByRole('button', { name: 'Siparişi ver' }));
    expect(await screen.findByRole('heading', { name: 'Siparişin oluştu' })).toBeTruthy();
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
      quoteHandler(),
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
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Siparişi ver' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Sipariş oluşmuş olabilir/)).toBeTruthy();
    // Sepet duruyor (sipariş bilinmiyor).
    expect(cartStore.read(OWNER).lines).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Siparişi ver' }));
    expect(await screen.findByRole('heading', { name: '2 siparişin oluştu' })).toBeTruthy();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('geçersiz adet istek göndermez ve satırda gösterilir', async () => {
    const sent = vi.fn();
    server.use(
      quoteHandler(),
      getCreateOrderMockHandler(() => (sent(), { orders: [] })),
    );
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    const user = userEvent.setup();
    const quantity = within(line('Kariyer günü standı')).getByLabelText('Adet');
    await user.clear(quantity);
    await user.type(quantity, '0');
    expect(cartStore.read(OWNER).lines[0]?.quantity).toBe('0');
    await user.click(screen.getByRole('button', { name: 'Siparişi ver' }));
    const summary = await screen.findByRole('alert');
    expect(
      within(summary).getByRole('link', { name: /^Kariyer günü standı: Geçerli bir adet yaz/ }),
    ).toBeTruthy();
    expect(quantity.getAttribute('aria-invalid')).toBe('true');
    expect(sent).not.toHaveBeenCalled();
  });

  it('Go’nun genel reddi form düzeyinde (fatura bilgisi doğrulanmamış)', async () => {
    server.use(
      quoteHandler(),
      problem('post', '/api/v1/orgs/:orgId/orders', {
        code: 'orders.buyer_party_required',
        status: 422,
      }),
    );
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Siparişi ver' }));
    expect(
      await screen.findByText('Sipariş için şirketin doğrulanmış bir fatura bilgisi gerekir.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Sipariş oluşmuş olabilir/)).toBeNull();
  });

  it('boş sepet kataloğa, fatura bilgisi yoksa fatura bilgilerine yönlendirir (önizleme yok)', async () => {
    const quotes: unknown[] = [];
    server.use(quoteHandler(quotes));
    const view = renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />);
    expect(screen.getByText(/Sepetin boş/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Paketlere bak' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/teklifler`,
    );
    view.unmount();

    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={[]} />);
    expect(screen.getByRole('link', { name: 'Fatura bilgisi ekle' }).getAttribute('href')).toBe(
      `/sirket/${ORG}/yasal`,
    );
    expect(screen.getByText('Tutarları görmek için fatura bilgisini seç.')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(quotes).toHaveLength(0);
  });

  /** Çok kalemli ret (BE-139/140): her reddedilen kalem kendi koduyla; problemin kodu ilk retin kodu. */
  const twoRefusals = () =>
    HttpResponse.json(
      {
        type: 'urn:koro:problem:catalog.sold_out',
        title: 'Not enough stock left',
        status: 409,
        code: 'catalog.sold_out',
        errors: [
          {
            location: 'body.lines[0].offering_id',
            message: 'Not enough stock left',
            code: 'catalog.sold_out',
          },
          {
            location: 'body.lines[1].offering_id',
            message: 'Payee is not active',
            code: 'catalog.payee_not_active',
          },
        ],
      },
      { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
    );
  const asBuyer = (locale: 'tr' | 'en' = 'tr') =>
    renderWithProviders(
      <ProblemAudienceProvider audience="buyer">
        <CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />
      </ProblemAudienceProvider>,
      { locale },
    );
  const BUYER_PAYEE = 'Bu paket şu an satın alınamıyor: satıcının ödeme bilgileri tamamlanmamış.';

  it.each([
    [
      'tr',
      'Siparişi ver',
      'Bu paket şu an satın alınamıyor: satıcının onaylı bir banka hesabı yok. Kalemi sepetten çıkar ya da daha sonra yeniden dene.',
    ],
    [
      'en',
      'Place order',
      'This offering cannot be purchased right now: the seller has no approved bank account. Remove it from the cart or try again later.',
    ],
  ] as const)(
    'satıcının onaylı hesabı yok (%s): sepette satın alınamadığı yazar, havale uyarısı değil (WEB-233)',
    async (locale, submit, text) => {
      server.use(
        quoteHandler(),
        problem('post', '/api/v1/orgs/:orgId/orders', {
          code: 'parties.no_approved_account',
          status: 409,
          errors: [
            {
              location: 'body.lines[0].offering_id',
              message: 'No approved bank account',
              code: 'parties.no_approved_account',
            },
          ],
        }),
      );
      fillCart(STAND);
      asBuyer(locale);
      await userEvent.setup().click(screen.getByRole('button', { name: submit }));
      await screen.findByRole('alert');
      expect(within(line('Kariyer günü standı')).getByText(text)).toBeTruthy();
    },
  );

  it('sipariş reddinde iki farklı kodlu kalem kendi satırında kendi metniyle (alıcı yüzeyi)', async () => {
    server.use(
      quoteHandler(),
      http.post('*/api/v1/orgs/:orgId/orders', () => twoRefusals()),
    );
    fillCart(STAND, WORKSHOP);
    asBuyer();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Siparişi ver' }));

    const summary = await screen.findByRole('alert');
    expect(
      within(summary).getByRole('link', { name: 'Kariyer günü standı: Yeterli stok kalmadı.' }),
    ).toBeTruthy();
    expect(
      within(summary).getByRole('link', { name: new RegExp(`^Atölye paketi: ${BUYER_PAYEE}`) }),
    ).toBeTruthy();
    expect(within(line('Kariyer günü standı')).getByText('Yeterli stok kalmadı.')).toBeTruthy();
    expect(within(line('Atölye paketi')).getByText(new RegExp(BUYER_PAYEE))).toBeTruthy();
    expect(within(line('Atölye paketi')).queryByText('Yeterli stok kalmadı.')).toBeNull();
    for (const title of ['Kariyer günü standı', 'Atölye paketi']) {
      expect(within(line(title)).getByLabelText('Adet').getAttribute('aria-invalid')).toBe('true');
    }
  });

  it('önizleme reddinde iki farklı kodlu kalem aynı anda işaretlenir', async () => {
    server.use(http.post('*/api/v1/orgs/:orgId/orders/quote', () => twoRefusals()));
    fillCart(STAND, WORKSHOP);
    asBuyer();
    expect(
      await within(line('Kariyer günü standı')).findByText('Yeterli stok kalmadı.', {}, LATER),
    ).toBeTruthy();
    expect(within(line('Atölye paketi')).getByText(new RegExp(BUYER_PAYEE))).toBeTruthy();
    expect(screen.getByText(/Sepetteki 2 kalem şu an satın alınamıyor/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kodsuz eski yanıtta bütün reddedilen kalemler problemin koduyla', async () => {
    server.use(
      http.post('*/api/v1/orgs/:orgId/orders/quote', () =>
        HttpResponse.json(
          {
            type: 'urn:koro:problem:catalog.sold_out',
            title: 'sold out',
            status: 409,
            code: 'catalog.sold_out',
            errors: [
              { location: 'body.lines[0].offering_id', message: 'sold out' },
              { location: 'body.lines[1].offering_id', message: 'payee' },
            ],
          },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    fillCart(STAND, WORKSHOP);
    asBuyer();
    expect(
      await within(line('Atölye paketi')).findByText('Yeterli stok kalmadı.', {}, LATER),
    ).toBeTruthy();
    expect(within(line('Kariyer günü standı')).getByText('Yeterli stok kalmadı.')).toBeTruthy();
  });

  it('İngilizce: kalem başına kodlu ret', async () => {
    server.use(http.post('*/api/v1/orgs/:orgId/orders/quote', () => twoRefusals()));
    fillCart(STAND, WORKSHOP);
    asBuyer('en');
    expect(
      await within(line('Kariyer günü standı')).findByText('Not enough stock left.', {}, LATER),
    ).toBeTruthy();
    expect(
      within(line('Atölye paketi')).getByText(/the seller's payment details are incomplete/),
    ).toBeTruthy();
    expect(screen.getByText(/2 items in the cart cannot be bought now/)).toBeTruthy();
  });

  it('İngilizce', async () => {
    server.use(quoteHandler());
    fillCart(STAND);
    renderWithProviders(<CartCheckout orgId={ORG} userId={USER} parties={PARTIES} />, {
      locale: 'en',
    });
    expect(screen.getByRole('heading', { name: 'Lines' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Place order' })).toBeTruthy();
    expect(screen.getByText(/stock is confirmed when the order is placed/)).toBeTruthy();
    const draft = await screen.findByRole('article', { name: 'Draft order 1' }, LATER);
    expect(plain(draft.textContent)).toContain('₺1.200,00');
    expect(within(line('Kariyer günü standı')).getByText('Bilgisayar Kulübü')).toBeTruthy();
  });
});
