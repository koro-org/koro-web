// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReplacePayoutReceipt } from '@/features/admin/finance/payouts/components/replace-receipt';
import {
  getAdminReplacePayoutReceiptMockHandler,
  getDownloadOrgPayoutReceiptMockHandler,
} from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import type { PayoutAdminDTO, PayoutDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import tr from '@/messages/tr.json';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { PayoutDetails } from './components/payout-details';
import { toPayoutView } from './view';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  vi.mocked(hardNavigate).mockReset();
  navigationMock.router.refresh.mockReset();
});

const ORG = '0190a000-0000-7000-8000-00000000c001';
const RECEIPT = 'https://s3.koro.example/receipts/po1.pdf?X-Amz-Signature=sig';

const payout = (over: Partial<PayoutDTO> = {}): PayoutDTO => ({
  payout_id: '0190a000-0000-7000-8000-00000000003a',
  payee_id: '0190a000-0000-7000-8000-0000000000ba',
  org_id: ORG,
  status: 'paid',
  amount: 1080000,
  currency: 'TRY',
  holder_snapshot: 'Örnek Üniversitesi Vakfı',
  iban_masked: 'TR76 **** **** **** **** 0003',
  created_at: '2026-11-18T09:00:00Z',
  approved_at: '2026-11-19T09:00:00Z',
  paid_at: '2026-11-20T09:00:00Z',
  bank_reference: 'EFT-20261120-7781',
  items: [
    {
      line_id: '0190a000-0000-7000-8000-00000000001a',
      order_id: '0190a000-0000-7000-8000-00000000002a',
      order_no: 'KR7Q2M9TXA',
      amount: 1080000,
    },
  ],
  ...over,
});

describe('hakediş ödemesi', () => {
  it('dekont adresi görünüm modeline girmez (eski receipt_url dahil); dekont yalnız ödenmişte', () => {
    const view = toPayoutView({ ...payout(), receipt_url: RECEIPT });
    expect(JSON.stringify(view)).not.toContain('X-Amz-Signature');
    expect(view.hasReceipt).toBe(true);
    expect(toPayoutView(payout({ status: 'approved' })).hasReceipt).toBe(false);
  });

  it('tutar Go’nun; dekont yalnız tıklanınca ayrı uçtan önbelleksiz alınır ve açılır', async () => {
    const urls: string[] = [];
    server.use(
      getDownloadOrgPayoutReceiptMockHandler(({ request }) => {
        urls.push(new URL(request.url).pathname);
        return { url: RECEIPT, expires_at: '2026-11-20T09:05:00Z' };
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <PayoutDetails orgId={ORG} payout={toPayoutView(payout())} saleHref={(id) => `/s/${id}`} />,
    );
    expect(screen.getAllByText(/₺10\.800,00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/TR76 \*{4}/)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('X-Amz-Signature');
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dekontu indir' }));
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(RECEIPT));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    expect(urls).toEqual([
      `/api/v1/orgs/${ORG}/payouts/0190a000-0000-7000-8000-00000000003a/receipt`,
    ]);
    fetchSpy.mockRestore();
  });
});

describe('reddedilen dekont (BE-154 receipt_file_state)', () => {
  const PAYOUT = '0190a000-0000-7000-8000-00000000003a';
  const render = (over: Partial<PayoutDTO>, replace?: boolean) =>
    renderWithProviders(
      <PayoutDetails
        orgId={ORG}
        payout={toPayoutView(payout(over))}
        saleHref={(id) => `/s/${id}`}
        receiptReplace={replace ? <ReplacePayoutReceipt payoutId={PAYOUT} /> : undefined}
      />,
    );

  it('kulüp/üniversite: rozet, indirme yok, finansın yenileyeceği söylenir', () => {
    expect(toPayoutView(payout({ receipt_file_state: 'rejected' })).receipt_file_state).toBe(
      'rejected',
    );
    render({ receipt_file_state: 'rejected' });
    expect(screen.getByText('Dekont reddedildi (güvenlik taraması).')).toBeTruthy();
    expect(screen.getByText(/finans ekibi dekontu yeniden yükleyecek/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dekontu indir' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dekontu yeniden yükle' })).toBeNull();
  });

  it('taranmamış dekont: not, indirme yok; temiz ya da alan yoksa indirme var', () => {
    const { unmount } = render({ receipt_file_state: 'pending' });
    expect(screen.getByText(/güvenlik taramasında/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dekontu indir' })).toBeNull();
    unmount();
    render({ receipt_file_state: 'clean', receipt_downloadable: true });
    expect(screen.getByRole('button', { name: 'Dekontu indir' })).toBeTruthy();
  });

  it('kaydın tarafı olan personel (BE-258): temiz dekont ama receipt_downloadable false → taraf notu, indirme yok', () => {
    expect(toPayoutView(payout()).receiptPartyOnly).toBe(false);
    expect(
      toPayoutView(payout({ status: 'approved', receipt_file_state: 'clean' })).receiptPartyOnly,
    ).toBe(false);
    // Adresin varlığı ya da yokluğu artık belirleyici değil.
    expect(toPayoutView(payout({ receipt_file_state: 'clean' })).receiptPartyOnly).toBe(false);
    // Taranmamış/reddedilmiş dosyanın false'u taraf notu değildir.
    for (const state of ['pending', 'rejected'] as const) {
      expect(
        toPayoutView(payout({ receipt_file_state: state, receipt_downloadable: false }))
          .receiptPartyOnly,
      ).toBe(false);
    }
    render({ receipt_file_state: 'clean', receipt_downloadable: false, receipt_url: RECEIPT });
    expect(screen.getByRole('note').textContent).toBe(tr.partyErrors.forbidden);
    expect(screen.queryByRole('button', { name: 'Dekontu indir' })).toBeNull();
  });

  it('indirme ucunun 403’ü düğmenin yanında taraf notudur', async () => {
    server.use(
      problem('get', `/api/v1/orgs/${ORG}/payouts/${PAYOUT}/receipt`, {
        status: 403,
        code: 'forbidden',
      }),
    );
    render({});
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dekontu indir' }));
    expect((await screen.findByRole('alert')).textContent).toBe(tr.partyErrors.forbidden);
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('finans: yeni payout_receipt yüklemesi → adminReplacePayoutReceipt, Idempotency-Key, yenileme', async () => {
    const api = uploadHandlers();
    const replaced = recorder();
    const seen: { path: string; key: string | null }[] = [];
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getAdminReplacePayoutReceiptMockHandler(async (info) => {
        await replaced.record(info);
        seen.push({
          path: new URL(info.request.url).pathname,
          key: info.request.headers.get('idempotency-key'),
        });
        return payout({ receipt_file_state: 'pending' }) as PayoutAdminDTO;
      }),
    );
    render({ receipt_file_state: 'rejected' }, true);
    expect(screen.getByText(/bankanın dekontunu yeniden yükle/)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Dekontu yeniden yükle' }));
    await user.upload(screen.getByLabelText('Yeni dekont'), pdf('dekont.pdf'));
    await user.click(screen.getByRole('button', { name: 'Dekontu yeniden yükle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(api.create.bodies).toEqual([expect.objectContaining({ purpose: 'payout_receipt' })]);
    expect(api.create.bodies[0]).not.toHaveProperty('org_id');
    expect(replaced.bodies).toEqual([{ receipt_file_id: FILE_ID }]);
    expect(seen[0]!.path).toBe(`/api/v1/admin/payouts/${PAYOUT}/replace-receipt`);
    expect(seen[0]!.key).toBeTruthy();
  });

  it('409 files.not_rejected çevrili ileti; bağlanmamış dosya silinir', async () => {
    const api = uploadHandlers();
    const deleted: string[] = [];
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      http.delete('*/api/v1/files/:fileId', ({ params }) => {
        deleted.push(String(params.fileId));
        return new HttpResponse(null, { status: 204 });
      }),
      problem('post', '/api/v1/admin/payouts/:payoutId/replace-receipt', {
        status: 409,
        code: 'files.not_rejected',
      }),
    );
    render({ receipt_file_state: 'rejected' }, true);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Dekontu yeniden yükle' }));
    await user.upload(screen.getByLabelText('Yeni dekont'), pdf('dekont.pdf'));
    await user.click(screen.getByRole('button', { name: 'Dekontu yeniden yükle' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Yalnız reddedilmiş dosya yeniden yüklenebilir',
    );
    expect(deleted).toEqual([FILE_ID]);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});
