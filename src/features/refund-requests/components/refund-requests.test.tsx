// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateOrderRefundRequestMockHandler,
  getDownloadRefundRequestEvidenceMockHandler,
  getListOrgSalesRefundRequestsMockHandler,
  getWithdrawRefundRequestMockHandler,
} from '@/lib/api/generated/endpoints/payments/payments.msw';
import { hardNavigate } from '@/lib/hard-navigate';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import {
  FULL_IBAN,
  MASKED_IBAN,
  refundOptionDto,
  refundRequestDto,
  RR_COMPANY,
  RR_ID,
  RR_LINE,
  RR_ORDER,
  RR_SELLER,
} from '@/test/fixtures/refund-requests';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { toRefundOptionView, toRefundRequestRow, toSellerRefundRequestView } from '../model';
import { RefundCreatePanel, RefundOptions } from './refund-options';
import { RefundEvidenceDownload, WithdrawRefundRequest } from './refund-request-actions';
import { RefundRequestPages } from './refund-request-pages';
import { RefundRequestSummary } from './refund-request-summary';

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => '/sirket/iade-talepleri',
}));
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  navigationMock.router.push.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

const IBAN_INVALID = tr.payees.form.ibanInvalid;
const TOO_BIG = tr.refundRequests.form.amountTooBig;

function renderOptions(over: Parameters<typeof refundOptionDto>[0] = {}, admin = true) {
  return renderWithProviders(
    <RefundOptions
      orgId={RR_COMPANY}
      orderId={RR_ORDER}
      currency="TRY"
      lines={[toRefundOptionView(refundOptionDto(over))]}
      admin={admin}
    />,
  );
}

describe('alıcı: siparişin kalem seçenekleri (Go’nun tutarı, süresi, engeli)', () => {
  it('uygun kalem: tutar ve son tarih Go’dan; form yalnız yönetici ipucunda', () => {
    const { unmount } = renderOptions({ request_deadline: '2026-11-25T08:00:00Z' });
    const line = screen.getByRole('radio', { name: /Bahar Şenliği Stant Paketi/ });
    expect((line as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/İade edilebilir ₺1\.250,50 · son gün 25 Kasım 2026/)).toBeTruthy();
    expect(screen.getByLabelText('Tutar (TL)')).toBeTruthy();
    unmount();
    // İşe alım (Q-29) görür ama talep açamaz.
    renderOptions({}, false);
    expect(screen.queryByLabelText('Tutar (TL)')).toBeNull();
    expect(screen.getByText('İade edilebilir ₺1.250,50')).toBeTruthy();
  });

  it('engelli kalem: neden yazılır, form yok; bekleyen talebe bağlantı', () => {
    renderOptions({
      eligible: false,
      refundable_amount: 0,
      blocked_reason: 'open_request',
      open_refund_request_id: RR_ID,
    });
    expect(screen.getByText(tr.refundRequests.blocked.open_request)).toBeTruthy();
    expect((screen.getByRole('radio') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Tutar (TL)')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Karar bekleyen talebi gör' }).getAttribute('href'),
    ).toBe(`/sirket/${RR_COMPANY}/iade-talepleri/${RR_ID}`);
  });

  it('süresi dolan kalem: Go’nun nedeni (istemci saati yok)', () => {
    renderOptions({ eligible: false, refundable_amount: 0, blocked_reason: 'window_closed' });
    expect(screen.getByText('Bu kalem için iade talep süresi doldu.')).toBeTruthy();
  });
});

describe('alıcı: iade talebi formu', () => {
  it('tutar Go’nun sınırıyla başlar ve aşılamaz; IBAN ön denetimi; gövde + anahtar; ayrıntıya geçilir', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreateOrderRefundRequestMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return refundRequestDto();
      }),
    );
    renderOptions();
    const user = userEvent.setup();
    const amount = screen.getByLabelText('Tutar (TL)') as HTMLInputElement;
    expect(amount.value).toBe('1250,50');
    expect(screen.getByText('En çok ₺1.250,50 talep edebilirsin.')).toBeTruthy();
    await user.clear(amount);
    await user.type(amount, '1250,51');
    await user.type(screen.getByLabelText('Açıklama'), 'Stant kurulmadı, alan boştu.');
    const iban = screen.getByLabelText('İadenin yapılacağı IBAN');
    expect(iban.getAttribute('autocomplete')).toBe('off');
    await user.type(iban, 'TR34 0006 1005 1978 6457 8413 26');
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    expect((await screen.findAllByText(TOO_BIG)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(IBAN_INVALID).length).toBeGreaterThan(0);
    expect(created.bodies).toHaveLength(0);

    await user.clear(amount);
    await user.type(amount, '1.000');
    await user.clear(iban);
    await user.type(iban, 'tr33 0006 1005 1978 6457 8413 26');
    await user.selectOptions(screen.getByLabelText('Neden'), 'event_cancelled');
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    await waitFor(() => expect(navigationMock.router.push).toHaveBeenCalled());
    expect(created.bodies).toEqual([
      {
        order_line_id: RR_LINE,
        amount: 100000,
        reason: 'event_cancelled',
        explanation: 'Stant kurulmadı, alan boştu.',
        target_iban: FULL_IBAN,
      },
    ]);
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(navigationMock.router.push).toHaveBeenCalledWith(
      `/sirket/${RR_COMPANY}/iade-talepleri?gonderildi=1`,
    );
  });

  it('kanıt şirket adına yüklenir, kimliği gövdeye girer', async () => {
    const api = uploadHandlers();
    const created = recorder();
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getCreateOrderRefundRequestMockHandler(async (info) => {
        await created.record(info);
        return refundRequestDto();
      }),
    );
    renderOptions();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Açıklama'), 'Etkinlik iptal edildi.');
    await user.type(screen.getByLabelText('İadenin yapılacağı IBAN'), FULL_IBAN);
    await user.upload(screen.getByLabelText('Kanıt (isteğe bağlı)'), pdf('iptal.pdf'));
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    await waitFor(() => expect(created.bodies).toHaveLength(1));
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'refund_request_evidence', org_id: RR_COMPANY }),
    ]);
    expect(created.bodies[0]).toMatchObject({ amount: 125050, evidence_file_id: FILE_ID });
  });

  it('Go’nun süre/bekleyen talep hatası çevrili ileti olarak', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/orders/:orderId/refund-requests', {
        status: 409,
        code: 'payments.refund_request_window_closed',
      }),
    );
    renderOptions();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Açıklama'), 'Teslim edilmedi hiç.');
    await user.type(screen.getByLabelText('İadenin yapılacağı IBAN'), FULL_IBAN);
    await user.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      tr.errors.payments.refund_request_window_closed,
    );
    expect(navigationMock.router.push).not.toHaveBeenCalled();
  });
});

describe('alıcı: iade talebi yan paneli (WEB-114)', () => {
  it('sipariş ön seçimiyle açık gelir; gönderimden sonra kapanır, listeye dönülür', async () => {
    server.use(getCreateOrderRefundRequestMockHandler(() => refundRequestDto()));
    renderWithProviders(
      <RefundCreatePanel
        orgId={RR_COMPANY}
        admin
        orders={[{ orderId: RR_ORDER, orderNo: 'KR0000001' }]}
        selection={{
          orderId: RR_ORDER,
          orderNo: 'KR0000001',
          currency: 'TRY',
          lines: [toRefundOptionView(refundOptionDto())],
        }}
      />,
    );
    const user = userEvent.setup();
    const name = tr.refundRequests.order.panelTitle;
    const panel = screen.getByRole('dialog', { name });
    await user.type(within(panel).getByLabelText('Açıklama'), 'Teslim edilmedi hiç.');
    await user.type(within(panel).getByLabelText('İadenin yapılacağı IBAN'), FULL_IBAN);
    await user.click(within(panel).getByRole('button', { name: 'Talebi gönder' }));
    await waitFor(() =>
      expect(navigationMock.router.push).toHaveBeenCalledWith(
        `/sirket/${RR_COMPANY}/iade-talepleri?gonderildi=1`,
      ),
    );
    // Aynı sayfaya istemci gezinmesinde panel yeniden kurulmaz: açık kalsaydı modal listeyi örterdi.
    await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
  });
});

describe('talep eylemleri', () => {
  it('geri çekme onay adımından sonra, gövdesiz; sayfa yenilenir', async () => {
    const withdrawn = vi.fn();
    server.use(
      getWithdrawRefundRequestMockHandler((info) => {
        withdrawn(String(info.params.refundRequestId));
        return refundRequestDto({ status: 'withdrawn' });
      }),
    );
    renderWithProviders(<WithdrawRefundRequest refundRequestId={RR_ID} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Talebi geri çek' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Talebi geri çekmek istiyor musun?' }),
    ).toBeTruthy();
    expect(withdrawn).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Talebi geri çek' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(withdrawn).toHaveBeenCalledWith(RR_ID);
  });

  it('kanıt yalnız tıklanınca, önbelleksiz açılır', async () => {
    const url = 'https://s3.koro.example/evidence/iptal.pdf?X-Amz-Signature=e';
    server.use(
      getDownloadRefundRequestEvidenceMockHandler({ url, expires_at: '2026-10-26T08:05:00Z' }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<RefundEvidenceDownload refundRequestId={RR_ID} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kanıt dosyasını indir' }));
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(url));
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('kaydın tarafı olan personele kanıt 403: düğmenin yanında taraf notu (BE-254)', async () => {
    server.use(
      problem('get', `/api/v1/refund-requests/${RR_ID}/evidence`, {
        status: 403,
        code: 'forbidden',
      }),
    );
    renderWithProviders(<RefundEvidenceDownload refundRequestId={RR_ID} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kanıt dosyasını indir' }));
    expect((await screen.findByRole('alert')).textContent).toBe(tr.partyErrors.forbidden);
  });
});

describe('satıcı görünümü', () => {
  it('özette alıcının IBAN’ı yok; ret gerekçesi aynen; iade durumu', () => {
    const view = toSellerRefundRequestView(
      refundRequestDto({
        status: 'rejected',
        rejection_reason: 'Teslim kanıtı yüklendi.',
        decided_at: '2026-10-27T08:00:00Z',
      }),
    );
    renderWithProviders(
      <RefundRequestSummary request={view} viewer="seller" orderHref="/kulup/x/satislar/y" />,
    );
    expect(screen.queryByText(MASKED_IBAN)).toBeNull();
    expect(screen.queryByText('İadenin gideceği hesap')).toBeNull();
    expect(screen.getByText('Teslim kanıtı yüklendi.')).toBeTruthy();
    expect(screen.getByText('Örnek Teknoloji A.Ş.')).toBeTruthy();
    // Satıcı kendi adını tekrar görmez.
    expect(screen.queryByText('Robotik Kulübü')).toBeNull();
    expect(screen.getByText('Reddedildi')).toBeTruthy();
  });

  it('liste devamı satıcı ucundan, süzgeçle; satır satıcı ayrıntısına bağlanır', async () => {
    const urls: URL[] = [];
    server.use(
      getListOrgSalesRefundRequestsMockHandler(({ request }) => {
        urls.push(new URL(request.url));
        return { items: [refundRequestDto({ refund_request_id: RR_LINE, line_title: 'Afiş' })] };
      }),
    );
    renderWithProviders(
      <RefundRequestPages
        source={{ kind: 'seller', orgId: RR_SELLER, panel: 'club', params: { status: ['open'] } }}
        first={{ items: [toRefundRequestRow(refundRequestDto())], next_cursor: 'c1' }}
        pageSize={25}
        empty="yok"
      />,
    );
    const first = screen.getByRole('article', { name: /Bahar Şenliği Stant Paketi/ });
    expect(within(first).getByRole('link').getAttribute('href')).toBe(
      `/kulup/${RR_SELLER}/satislar/iade-talepleri/${RR_ID}`,
    );
    // Satır açıklama taşımaz.
    expect(screen.queryByText(/Stant kurulmadı/)).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: tr.forms.loadMore }));
    expect(await screen.findByRole('article', { name: /Afiş/ })).toBeTruthy();
    expect(urls[0]!.pathname).toBe(`/api/v1/orgs/${RR_SELLER}/sales/refund-requests`);
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      status: 'open',
      limit: '25',
      cursor: 'c1',
    });
  });

  it('İngilizce metinler de var', () => {
    renderWithProviders(<WithdrawRefundRequest refundRequestId={RR_ID} />, { locale: 'en' });
    expect(screen.getByRole('button', { name: en.refundRequests.buyer.withdraw })).toBeTruthy();
  });
});
