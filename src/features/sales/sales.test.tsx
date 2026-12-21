// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetOrderLineEvidenceMockHandler,
  getListOrgSalesMockHandler,
  getMarkOrderLineFulfilledMockHandler,
  getReplaceOrderLineEvidenceMockHandler,
} from '@/lib/api/generated/endpoints/orders/orders.msw';
import type { LineStateDTO, OrderLineDTO, SellerLineDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { SalesListView } from './components/sales-list';
import { SellerOrder } from './components/seller-order';
import { STATUS_ENUMS } from './components/status-label';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

const ORG = '0190a000-0000-7000-8000-00000000c001';
const LINE = '0190a000-0000-7000-8000-00000000001a';
const ORDER = '0190a000-0000-7000-8000-00000000002a';

const sale = (over: Partial<SellerLineDTO> = {}): SellerLineDTO => ({
  line_id: LINE,
  order_id: ORDER,
  order_no: 'KR7Q2M9TXA',
  order_status: 'paid',
  seller_status: 'paid',
  currency: 'TRY',
  buyer_title: 'Örnek Teknoloji A.Ş.',
  title_snapshot: 'Bahar Şenliği Stant Paketi',
  quantity: 1,
  gross_amount: 1200000,
  seller_net_amount: 1080000,
  fulfillment_status: 'pending',
  has_fulfillment_evidence: false,
  ...over,
});

const lineState: LineStateDTO = {
  line_id: LINE,
  order_id: ORDER,
  order_no: 'KR7Q2M9TXA',
  order_status: 'in_fulfilment',
  seller_status: 'in_fulfilment',
  fulfillment_status: 'marked',
  has_fulfillment_evidence: true,
};

describe('satışlar', () => {
  it('etkinlik süzgeci (BE-199): devam sayfası aynı event_id ile; boş listede etkinlik metni', async () => {
    const EVENT = '0190a000-0000-7000-8000-0000000000e1';
    const seen: URLSearchParams[] = [];
    server.use(
      getListOrgSalesMockHandler(({ request }) => {
        seen.push(new URL(request.url).searchParams);
        return { items: [sale({ line_id: '0190a000-0000-7000-8000-00000000001b' })] };
      }),
    );
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        eventId={EVENT}
        first={{ items: [sale()], next_cursor: 'c1' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: tr.forms.loadMore }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.get('event_id')).toBe(EVENT);
    expect(seen[0]!.get('cursor')).toBe('c1');

    document.body.innerHTML = '';
    renderWithProviders(
      <SalesListView orgId={ORG} kind="club" eventId={EVENT} first={{ items: [] }} />,
    );
    expect(screen.getByText(tr.sales.list.emptyEvent)).toBeTruthy();
  });

  it('tutarlar Go’nun alanları (brüt ve net pay), sipariş bağlantısı kimlikle', () => {
    renderWithProviders(<SalesListView orgId={ORG} kind="club" first={{ items: [sale()] }} />);
    const row = screen.getByRole('article', { name: 'Bahar Şenliği Stant Paketi' });
    expect(within(row).getByText('₺12.000,00')).toBeTruthy();
    expect(within(row).getByText('₺10.800,00')).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'Sipariş KR7Q2M9TXA' }).getAttribute('href')).toBe(
      `/kulup/${ORG}/satislar/${ORDER}`,
    );
    expect(within(row).getByText('Teslim bekliyor')).toBeTruthy();
  });

  it('düşen kalem (BE-134 dropped_at) satış listesinde ve satıcı sipariş görünümünde işaretlenir', () => {
    const dropped = sale({
      order_status: 'awaiting_payment',
      seller_status: 'awaiting_payment',
      fulfillment_status: 'cancelled',
      dropped_at: '2026-10-27T09:30:00Z',
    });
    const view = renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{ items: [dropped, sale({ line_id: ORDER })] }}
      />,
    );
    const rows = screen.getAllByRole('article');
    expect(
      within(rows[0]!).getByText(/^Siparişten çıkarıldı: paket iptal edildiği için/),
    ).toBeTruthy();
    expect(rows[0]!.querySelector('time')?.getAttribute('dateTime')).toBe('2026-10-27T09:30:00Z');
    expect(within(rows[0]!).getByText(/Bu kalem için ödeme yapılmaz/)).toBeTruthy();
    expect(within(rows[1]!).queryByText(/Siparişten çıkarıldı/)).toBeNull();
    view.unmount();

    renderWithProviders(
      <SellerOrder
        orgId={ORG}
        order={{
          order_no: 'KR7Q2M9TXA',
          seller_status: 'awaiting_payment',
          placed_at: '2026-10-26T09:00:00Z',
          currency: 'TRY',
        }}
        lines={[
          {
            line_id: LINE,
            offering_id: '0190a000-0000-7000-8000-00000000000a',
            title_snapshot: 'Bahar Şenliği Stant Paketi',
            quantity: 1,
            unit_price_amount: 1000000,
            net_amount: 1000000,
            vat_rate_bp: 2000,
            vat_amount: 200000,
            vat_withheld_amount: 0,
            gross_amount: 1200000,
            payable_amount: 1200000,
            buyer_fee_amount: 0,
            fulfillment_status: 'cancelled',
            has_fulfillment_evidence: false,
            deliverables: [],
            seller: { org_id: ORG, name: 'Veri Kulübü' },
            dropped_at: '2026-10-27T09:30:00Z',
          },
        ]}
      />,
    );
    const article = screen.getByRole('article', { name: 'Bahar Şenliği Stant Paketi' });
    expect(within(article).getByText(/^Siparişten çıkarıldı:/)).toBeTruthy();
    expect(within(article).getByText('İptal edildi')).toBeTruthy();
  });

  it('düşen kalem İngilizce', () => {
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{
          items: [sale({ fulfillment_status: 'cancelled', dropped_at: '2026-10-27T09:30:00Z' })],
        }}
      />,
      { locale: 'en' },
    );
    expect(screen.getByText(/^Dropped: the offering was cancelled/)).toBeTruthy();
  });

  it('ödenmemiş siparişte teslim işareti yok; ipucu var', () => {
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{ items: [sale({ seller_status: 'awaiting_payment' })] }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Teslim edildi olarak işaretle' })).toBeNull();
    expect(screen.getByText(/Sipariş ödenince/)).toBeTruthy();
  });

  it('satıcı durumu yalnız seller_status (BE-141, Q-31): eski order_status okunmaz', () => {
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        // Eski alan farklı bir değer taşısa da (başka satıcının itirazı) gösterilen ve eylemi belirleyen seller_status.
        first={{ items: [sale({ order_status: 'awaiting_payment', seller_status: 'paid' })] }}
      />,
    );
    const row = screen.getByRole('article', { name: 'Bahar Şenliği Stant Paketi' });
    expect(within(row).getByText('Ödendi')).toBeTruthy();
    expect(within(row).queryByText('Ödeme bekleniyor')).toBeNull();
    expect(within(row).getByRole('button', { name: 'Teslim edildi olarak işaretle' })).toBeTruthy();
    expect(within(row).getByText('Sipariş durumu (senin kalemlerin)')).toBeTruthy();
  });

  it('teslim işareti: not + kanıt (satıcı org adına yükleme), Idempotency-Key, sonra yenileme', async () => {
    const api = uploadHandlers();
    const marked = recorder();
    const keys: (string | null)[] = [];
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getMarkOrderLineFulfilledMockHandler(async (info) => {
        await marked.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return lineState;
      }),
    );
    renderWithProviders(<SalesListView orgId={ORG} kind="club" first={{ items: [sale()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Teslim edildi olarak işaretle' }));
    await user.type(screen.getByLabelText('Not'), 'Stant kuruldu');
    await user.upload(screen.getByLabelText('Teslim kanıtı'), pdf('stant.pdf'));
    await user.click(screen.getByRole('button', { name: 'Teslim edildi olarak işaretle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'delivery_evidence', org_id: ORG }),
    ]);
    expect(marked.bodies).toEqual([{ note: 'Stant kuruldu', evidence_file_id: FILE_ID }]);
    expect(keys[0]).toBeTruthy();
  });

  it('kanıtsız işaret boş gövdeyle; Go 409 çevrili ileti', async () => {
    server.use(
      problem('post', '/api/v1/order-lines/:lineId/mark-fulfilled', {
        status: 409,
        code: 'orders.order_not_paid',
      }),
    );
    renderWithProviders(<SalesListView orgId={ORG} kind="club" first={{ items: [sale()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Teslim edildi olarak işaretle' }));
    await user.click(screen.getByRole('button', { name: 'Teslim edildi olarak işaretle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('henüz ödenmedi');
  });

  it('kanıt indirme yalnız tıklanınca, önbelleksiz', async () => {
    const url = 'https://s3.koro.example/evidence/stant.pdf?X-Amz-Signature=e';
    server.use(getGetOrderLineEvidenceMockHandler({ url, expires_at: '2026-11-20T09:05:00Z' }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{ items: [sale({ fulfillment_status: 'marked', has_fulfillment_evidence: true })] }}
      />,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Teslim kanıtını indir' }));
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(url));
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('reddedilen kanıt (BE-154): rozet, indirme yok; satıcı yeniden yükler (org adına), Idempotency-Key', async () => {
    const api = uploadHandlers(['pending', 'clean']);
    const replaced = recorder();
    const seen: { path: string; key: string | null }[] = [];
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getReplaceOrderLineEvidenceMockHandler(async (info) => {
        await replaced.record(info);
        seen.push({
          path: new URL(info.request.url).pathname,
          key: info.request.headers.get('idempotency-key'),
        });
        return { ...lineState, fulfillment_evidence_file_state: 'pending' };
      }),
    );
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{
          items: [
            sale({
              fulfillment_status: 'marked',
              has_fulfillment_evidence: true,
              fulfillment_evidence_file_state: 'rejected',
            }),
          ],
        }}
      />,
    );
    expect(screen.getByText('Teslim kanıtı güvenlik taramasından geçmedi.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Teslim kanıtını indir' })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    await user.upload(screen.getByLabelText('Yeni teslim kanıtı'), pdf('stant.pdf'));
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled(), {
      timeout: 4000,
    });
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'delivery_evidence', org_id: ORG }),
    ]);
    expect(replaced.bodies).toEqual([{ evidence_file_id: FILE_ID }]);
    expect(seen[0]!.path).toBe(`/api/v1/order-lines/${LINE}/replace-evidence`);
    expect(seen[0]!.key).toBeTruthy();
    // BE-158: bağlamadan önce tarama beklenir (completeUpload aynı özetle yeniden sorulur).
    expect(api.complete.bodies).toHaveLength(2);
    expect(api.complete.bodies[1]).toEqual(api.complete.bodies[0]);
  });

  it('kapalı kalemde (BE-158) reddedilen kanıt yenilenmez: ödenmiş, itiraz penceresi bitmiş ya da teslim tamam', () => {
    for (const over of [
      { fulfillment_status: 'marked', paid_out_at: '2026-10-30T09:00:00Z' },
      { fulfillment_status: 'marked', dispute_window_ends_at: '2020-01-01T00:00:00Z' },
      { fulfillment_status: 'fulfilled' },
    ] as const) {
      const { unmount } = renderWithProviders(
        <SalesListView
          orgId={ORG}
          kind="club"
          first={{
            items: [
              sale({
                ...over,
                has_fulfillment_evidence: true,
                fulfillment_evidence_file_state: 'rejected',
              }),
            ],
          }}
        />,
      );
      expect(screen.getByText(/artık yenilenemez/), JSON.stringify(over)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Kanıtı yeniden yükle' })).toBeNull();
      unmount();
    }
  });

  it('itirazlı kalemde yenileme açık; yenilenen kanıtta damga (fulfillment_evidence_replaced_at)', () => {
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{
          items: [
            sale({
              fulfillment_status: 'disputed',
              has_fulfillment_evidence: true,
              fulfillment_evidence_file_state: 'rejected',
              fulfillment_evidence_replaced_at: '2026-10-30T09:00:00Z',
            }),
          ],
        }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' })).toBeTruthy();
    expect(screen.getByText(/Dosya yenilendi/)).toBeTruthy();
    expect(document.querySelector('time[datetime="2026-10-30T09:00:00Z"]')).toBeTruthy();
  });

  it('yenileme 409 orders.invalid_state (kalem bu arada kapandı) çevrili ileti', async () => {
    const api = uploadHandlers(['clean']);
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      problem('post', '/api/v1/order-lines/:lineId/replace-evidence', {
        status: 409,
        code: 'orders.invalid_state',
      }),
    );
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{
          items: [
            sale({
              fulfillment_status: 'disputed',
              has_fulfillment_evidence: true,
              fulfillment_evidence_file_state: 'rejected',
            }),
          ],
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    await user.upload(screen.getByLabelText('Yeni teslim kanıtı'), pdf('stant.pdf'));
    await user.click(screen.getByRole('button', { name: 'Kanıtı yeniden yükle' }));
    expect((await screen.findByRole('alert')).textContent).toContain('bu durumdayken');
  });

  it('taranmamış kanıt (pending) satıcı sipariş görünümünde: not, indirme ve yeniden yükleme yok', () => {
    renderWithProviders(
      <SellerOrder
        orgId={ORG}
        order={{
          order_no: 'KR7Q2M9TXA',
          seller_status: 'in_fulfilment',
          placed_at: '2026-10-26T09:00:00Z',
          currency: 'TRY',
        }}
        lines={[
          {
            line_id: LINE,
            offering_id: '0190a000-0000-7000-8000-00000000000a',
            title_snapshot: 'Bahar Şenliği Stant Paketi',
            quantity: 1,
            unit_price_amount: 1000000,
            net_amount: 1000000,
            vat_rate_bp: 2000,
            vat_amount: 200000,
            vat_withheld_amount: 0,
            gross_amount: 1200000,
            payable_amount: 1200000,
            buyer_fee_amount: 0,
            fulfillment_status: 'marked',
            has_fulfillment_evidence: true,
            fulfillment_evidence_file_state: 'pending',
            deliverables: [],
            seller: { org_id: ORG, name: 'Veri Kulübü' },
          },
        ]}
      />,
    );
    expect(screen.getByText(/güvenlik taramasında/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Teslim kanıtını indir' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kanıtı yeniden yükle' })).toBeNull();
  });

  it('salt okur (kariyer merkezi, WEB-031): üniversite yolu, teslim işareti ve kanıt indirme yok', () => {
    const UNI = '0190a000-0000-7000-8000-00000000u001';
    const view = renderWithProviders(
      <SalesListView
        orgId={UNI}
        kind="university"
        delivery={false}
        first={{
          items: [
            sale(),
            sale({
              line_id: '0190a000-0000-7000-8000-00000000001b',
              fulfillment_status: 'marked',
              has_fulfillment_evidence: true,
            }),
          ],
        }}
      />,
    );
    const links = screen.getAllByRole('link', { name: 'Sipariş KR7Q2M9TXA' });
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      `/universite/${UNI}/satislar/${ORDER}`,
      `/universite/${UNI}/satislar/${ORDER}`,
    ]);
    expect(screen.queryByRole('button')).toBeNull();
    view.unmount();
    renderWithProviders(
      <SellerOrder
        orgId={UNI}
        delivery={false}
        order={{
          order_no: 'KR7Q2M9TXA',
          seller_status: 'in_fulfilment',
          buyer_title: 'Örnek Teknoloji A.Ş.',
          placed_at: '2026-10-04T09:00:00Z',
          currency: 'TRY',
        }}
        lines={[
          {
            line_id: LINE,
            offering_id: '0190a000-0000-7000-8000-00000000000a',
            title_snapshot: 'Bahar Şenliği Stant Paketi',
            quantity: 1,
            unit_price_amount: 1000000,
            net_amount: 1000000,
            vat_rate_bp: 2000,
            vat_amount: 200000,
            vat_withheld_amount: 0,
            gross_amount: 1200000,
            payable_amount: 1200000,
            buyer_fee_amount: 0,
            commission_amount: 100000,
            commission_vat_amount: 20000,
            seller_net_amount: 1080000,
            fulfillment_status: 'marked',
            has_fulfillment_evidence: true,
            deliverables: [],
            seller: { org_id: UNI, name: 'Örnek Üniversitesi' },
          },
        ]}
      />,
    );
    expect(screen.getByRole('article', { name: 'Bahar Şenliği Stant Paketi' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('satıcı görünümü: kalem tutarları, komisyon ve net pay Go’dan; alıcı toplamı yok', () => {
    const line: OrderLineDTO = {
      line_id: LINE,
      offering_id: '0190a000-0000-7000-8000-00000000000a',
      title_snapshot: 'Bahar Şenliği Stant Paketi',
      quantity: 1,
      unit_price_amount: 1000000,
      net_amount: 1000000,
      vat_rate_bp: 2000,
      vat_amount: 200000,
      vat_withheld_amount: 0,
      gross_amount: 1200000,
      payable_amount: 1200000,
      buyer_fee_amount: 0,
      commission_amount: 100000,
      commission_vat_amount: 20000,
      seller_net_amount: 1080000,
      fulfillment_status: 'fulfilled',
      fulfilled_via: 'buyer_confirmed',
      fulfilled_at: '2026-11-15T09:00:00Z',
      has_fulfillment_evidence: false,
      deliverables: [{ key: 'booth_3x3', label: '3x3 stant alanı' }],
      seller: { org_id: ORG, name: 'Veri Kulübü' },
    };
    renderWithProviders(
      <SellerOrder
        orgId={ORG}
        order={{
          order_no: 'KR7Q2M9TXA',
          seller_status: 'completed',
          buyer_title: 'Örnek Teknoloji A.Ş.',
          placed_at: '2026-10-04T09:00:00Z',
          paid_at: '2026-10-05T09:00:00Z',
          currency: 'TRY',
          model_code: 'C',
        }}
        lines={[line]}
      />,
    );
    const article = screen.getByRole('article', { name: 'Bahar Şenliği Stant Paketi' });
    const text = article.textContent ?? '';
    for (const amount of [
      '₺10.000,00',
      '₺2.000,00',
      '₺12.000,00',
      '₺1.000,00',
      '₺200,00',
      '₺10.800,00',
    ]) {
      expect(text).toContain(amount);
    }
    expect(text).toContain('%20');
    // Sıfır tevkifat gösterilmez; teslim tamamlanmış kalemde işaret düğmesi yok.
    expect(text).not.toContain('KDV tevkifatı');
    expect(within(article).queryByRole('button')).toBeNull();
    expect(screen.getByText('Örnek Teknoloji A.Ş.')).toBeTruthy();
    // Ödeme modeli ve ödenme zamanı satıcıya da döner (03 k26, BE-127).
    expect(screen.getByText(/C: alıcı, payını doğrudan/)).toBeTruthy();
    expect(screen.getByText('Ödeme tarihi')).toBeTruthy();
  });
});

describe('durum etiketleri', () => {
  const lookup = (messages: unknown, key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        messages,
      );

  it('sözleşmenin her enum değerinin tr ve en çevirisi var', () => {
    for (const messages of [tr, en]) {
      for (const [group, values] of Object.entries(STATUS_ENUMS)) {
        for (const value of values) {
          expect(typeof lookup(messages, `sales.${group}.${value}`), `${group}.${value}`).toBe(
            'string',
          );
        }
      }
    }
  });
});
