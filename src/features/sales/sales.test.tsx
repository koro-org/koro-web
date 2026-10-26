// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetOrderLineEvidenceMockHandler,
  getMarkOrderLineFulfilledMockHandler,
} from '@/lib/api/generated/endpoints/orders/orders.msw';
import type { OrderLineDTO, SellerLineDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { SalesListView } from './components/sales-list';
import { SellerOrder } from './components/seller-order';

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
  buyer_title: 'Örnek Teknoloji A.Ş.',
  title_snapshot: 'Bahar Şenliği Stant Paketi',
  quantity: 1,
  gross_amount: 1200000,
  seller_net_amount: 1080000,
  fulfillment_status: 'pending',
  has_fulfillment_evidence: false,
  ...over,
});

const lineState = {
  line_id: LINE,
  order_id: ORDER,
  order_no: 'KR7Q2M9TXA',
  order_status: 'in_fulfilment',
  fulfillment_status: 'marked',
  has_fulfillment_evidence: true,
};

describe('satışlar', () => {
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

  it('ödenmemiş siparişte teslim işareti yok; ipucu var', () => {
    renderWithProviders(
      <SalesListView
        orgId={ORG}
        kind="club"
        first={{ items: [sale({ order_status: 'awaiting_payment' })] }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Teslim edildi olarak işaretle' })).toBeNull();
    expect(screen.getByText(/Sipariş ödenince/)).toBeTruthy();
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
    await user.click(screen.getByRole('button', { name: 'Evet: Teslim edildi olarak işaretle' }));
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
    await user.click(screen.getByRole('button', { name: 'Evet: Teslim edildi olarak işaretle' }));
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
          status: 'completed',
          buyer_title: 'Örnek Teknoloji A.Ş.',
          placed_at: '2026-10-04T09:00:00Z',
          currency: 'TRY',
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
  });
});
