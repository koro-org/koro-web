// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAdminListPayeeReceivablesMockHandler } from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import {
  getAdminApproveBankAccountMockHandler,
  getAdminDownloadBankAccountEvidenceMockHandler,
  getAdminQueryPayeesMockHandler,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import {
  getAdminAcceptRefundRequestMockHandler,
  getAdminApproveIncomingTransferReturnMockHandler,
  getAdminApproveRefundMockHandler,
  getAdminCreateReceivableCollectionMockHandler,
  getAdminCreateRefundMockHandler,
  getAdminDownloadIncomingTransferReceiptMockHandler,
  getAdminMatchIncomingTransferMockHandler,
  getAdminQueryIncomingTransfersMockHandler,
  getAdminRejectRefundRequestMockHandler,
  getAdminReviewRefundRequestMockHandler,
} from '@/lib/api/generated/endpoints/payments/payments.msw';
import type {
  AdminPayeeDTO,
  MatchResultDTO,
  ReceivableCollectionDTO,
  RefundDTO,
} from '@/lib/api/generated/model';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { hardNavigate } from '@/lib/hard-navigate';
import tr from '@/messages/tr.json';
import { refundRequestDto } from '@/test/fixtures/refund-requests';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { BankAccountQueue } from './bank-accounts/components/bank-account-queue';
import { PayoutSteps } from './payouts/components/payout-steps';
import { PayeeListView } from './payees/components/payee-search';
import { RefundRequestDecision } from './refund-requests/components/refund-request-decision';
import { CreateRefundForm } from './refunds/components/create-refund-form';
import { RefundCard } from './refunds/components/refund-card';
import { TransferSearch } from './transfers/components/transfer-list';
import { TransferReceiptDownload } from './transfers/components/transfer-receipt';
import { TransferSteps } from './transfers/components/transfer-steps';
import {
  type BankAccountAdminRow,
  type PayoutAdminView,
  type RefundRequestDetailView,
  type RefundView,
  toRefundRequestDetailView,
  type TransferDetailView,
} from './view';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const THIRD = '0190a000-0000-7000-8000-0000000000a3';
const ID = '0190a000-0000-7000-8000-0000000000f1';
const FIN = ['finance_admin'];
const IBAN_INVALID = tr.payees.form.ibanInvalid;

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

/** İstek gövdesini ve `Idempotency-Key` başlığını toplar. */
function capture() {
  const calls: { body: unknown; key: string | null }[] = [];
  return {
    calls,
    async take({ request }: { request: Request }) {
      calls.push({
        body: await request.clone().json(),
        key: request.headers.get('Idempotency-Key'),
      });
    },
  };
}

const refund = (over: Partial<RefundView> = {}): RefundView => ({
  refund_id: '0190a000-0000-7000-8000-0000000000r1',
  payment_id: ID,
  order_id: ID,
  status: 'requested',
  amount: 125050,
  currency: 'TRY',
  reason: 'overpayment',
  method: 'bank_eft',
  requested_at: '2026-10-26T08:00:00Z',
  requested_by: OTHER,
  target_iban_masked: 'TR33 **** **** **** **** 8413 26',
  ...over,
});

describe('RefundCard (dört göz)', () => {
  it('kendi talebinde onay düğmesi yok; geri çekebilir ve kimin beklediği yazılır', () => {
    renderWithProviders(
      <RefundCard
        refund={refund({ requested_by: ME })}
        me={ME}
        roles={FIN}
        reauth="totp"
        onDone={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'İadeyi onayla' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Talebi geri çek' })).toBeTruthy();
    expect(screen.getByText(/ikinci bir finans yöneticisinin onayı bekleniyor/)).toBeTruthy();
  });

  it('başkasının talebi: açık onay kutusu + yeniden doğrulama + Idempotency-Key ile onaylanır', async () => {
    const sent = capture();
    server.use(
      getAdminApproveRefundMockHandler(async (info) => {
        await sent.take(info);
        return { ...refund(), status: 'approved', approved_by: ME } as RefundDTO;
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(
      <RefundCard refund={refund()} me={ME} roles={FIN} reauth="totp" onDone={onDone} />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'İadeyi onayla' }));
    expect(
      screen.getByText(/₺1\.250,50 tutarındaki iade TR33 \*\*\*\* .* 8413 26 hesabına/),
    ).toBeTruthy();
    // Onay kutusu işaretlenmeden form yok.
    expect(screen.queryByLabelText('Doğrulama kodu')).toBeNull();
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    await u.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await u.click(screen.getAllByRole('button', { name: 'İadeyi onayla' }).at(-1)!);
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent.calls).toHaveLength(1);
    expect(sent.calls[0]!.body).toEqual({ reauth: { totp_code: '123456' } });
    expect(sent.calls[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(onDone.mock.calls[0]![0]).toBe('approve');
  });

  it('paranın yattığı kurumun üyesine 403: düğme açık, formda taraf notu (BE-256)', async () => {
    server.use(
      problem('post', '/api/v1/admin/refunds/:refundId/approve', {
        status: 403,
        code: 'forbidden',
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(
      <ProblemAudienceProvider audience="party">
        <RefundCard refund={refund()} me={ME} roles={FIN} reauth="totp" onDone={onDone} />
      </ProblemAudienceProvider>,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'İadeyi onayla' }));
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    await u.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await u.click(screen.getAllByRole('button', { name: 'İadeyi onayla' }).at(-1)!);
    expect(await screen.findByText(tr.partyErrors.forbidden)).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('platform yöneticisi iadeyi görür ama onay düğmesi görmez (onay yalnız fin); IBAN’ı gerekçeyle görebilir', () => {
    renderWithProviders(
      <RefundCard
        refund={refund()}
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
        onDone={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['IBAN’ı göster']);
  });

  it('hedef IBAN’ı olmayan iadede (ör. kart) gösterme düğmesi yok', () => {
    renderWithProviders(
      <RefundCard
        refund={refund({ target_iban_masked: undefined })}
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
        onDone={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('CreateRefundForm', () => {
  it('IBAN ön denetimi; tutar TL’den kuruşa; gövde + anahtar', async () => {
    const sent = capture();
    server.use(
      getAdminCreateRefundMockHandler(async (info) => {
        await sent.take(info);
        return refund() as RefundDTO;
      }),
    );
    const onDone = vi.fn();
    renderWithProviders(
      <CreateRefundForm
        id="t"
        payments={[{ payment_id: ID, available_amount: 500000 }]}
        currency="TRY"
        fixedLineId={THIRD}
        amount={125050}
        onDone={onDone}
      />,
    );
    const u = userEvent.setup();
    expect((screen.getByLabelText('Tutar (TL)') as HTMLInputElement).value).toBe('1250,50');
    const iban = screen.getByLabelText('Alıcının IBAN’ı');
    expect(iban.getAttribute('autocomplete')).toBe('off');
    await u.type(iban, 'TR34 0006 1005 1978 6457 8413 26');
    await u.click(screen.getByRole('button', { name: 'İade talebi aç' }));
    expect((await screen.findAllByText(IBAN_INVALID)).length).toBeGreaterThan(0);
    expect(sent.calls).toHaveLength(0);
    await u.clear(iban);
    await u.type(iban, 'tr33 0006 1005 1978 6457 8413 26');
    await u.click(screen.getByRole('button', { name: 'İade talebi aç' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent.calls[0]!.body).toEqual({
      payment_id: ID,
      amount: 125050,
      reason: 'other',
      target_iban: 'TR330006100519786457841326',
      order_line_id: THIRD,
    });
    expect(sent.calls[0]!.key).toBeTruthy();
  });
});

const payout = (over: Partial<PayoutAdminView> = {}): PayoutAdminView => ({
  payout_id: '0190a000-0000-7000-8000-0000000000p1',
  payee_id: ID,
  org_id: ID,
  bank_account_id: ID,
  status: 'pending_approval',
  amount: 108000000,
  currency: 'TRY',
  holder_snapshot: 'Örnek Üniversitesi Vakfı',
  iban_masked: 'TR76 **** **** **** **** 0000 03',
  created_at: '2026-10-25T08:00:00Z',
  created_by: OTHER,
  hasReceipt: false,
  receiptPartyOnly: false,
  ...over,
});

describe('PayoutSteps (dört göz + erken EFT)', () => {
  it('oluşturan onay düğmesi görmez', () => {
    renderWithProviders(
      <PayoutSteps payout={payout({ created_by: ME })} me={ME} roles={FIN} reauth="totp" />,
    );
    expect(screen.queryByRole('button', { name: 'Hakedişi onayla' })).toBeNull();
    expect(screen.getByText(/ikinci bir finans yöneticisinin onayı bekleniyor/)).toBeTruthy();
  });

  it('başkası onaylayabilir; platform yöneticisine adım yok', () => {
    const { unmount } = renderWithProviders(
      <PayoutSteps payout={payout()} me={ME} roles={FIN} reauth="totp" />,
    );
    expect(screen.getByRole('button', { name: 'Hakedişi onayla' })).toBeTruthy();
    unmount();
    renderWithProviders(
      <PayoutSteps payout={payout()} me={ME} roles={['platform_admin']} reauth="totp" />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('EFT kaydında çıkış zamanı onaydan önceyse uyarı', async () => {
    renderWithProviders(
      <PayoutSteps
        payout={payout({
          status: 'approved',
          approved_by: THIRD,
          approved_at: '2026-10-26T09:00:00Z',
        })}
        me={ME}
        roles={FIN}
        reauth="totp"
      />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'EFT’yi kaydet' }));
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    const paidAt = screen.getByLabelText('Paranın bankadan çıkış zamanı');
    expect(screen.queryByText(/ikinci onaydan önce/)).toBeNull();
    // 26 Ekim 11:00 İstanbul = 08:00Z, onaydan (09:00Z) önce.
    await u.type(paidAt, '2026-10-26T11:00');
    expect(await screen.findByText(/ikinci onaydan önce yapılmış/)).toBeTruthy();
    await u.clear(paidAt);
    await u.type(paidAt, '2026-10-26T13:00');
    await vi.waitFor(() => expect(screen.queryByText(/ikinci onaydan önce/)).toBeNull());
  });
});

const account = (over: Partial<BankAccountAdminRow> = {}): BankAccountAdminRow => ({
  bank_account_id: '0190a000-0000-7000-8000-0000000000b1',
  payee_id: ID,
  org_id: ID,
  status: 'pending_verification',
  party_title: 'Örnek Vakfı',
  holder_name: 'Örnek Vakfı',
  holder_matches_title: true,
  bank_code: '00061',
  iban_masked: 'TR33 **** **** **** **** 8413 26',
  submitted_at: '2026-10-26T08:00:00Z',
  submitted_by: OTHER,
  submitted_by_admin: false,
  evidencePartyOnly: false,
  ...over,
});

describe('BankAccountQueue (dört göz, kanıt)', () => {
  it('başvuran kontrol edemez, 1. göz onaylayamaz; başka biri onaylar', async () => {
    const sent = capture();
    server.use(
      getAdminApproveBankAccountMockHandler(async (info) => {
        await sent.take(info);
        return {
          ...account(),
          status: 'approved',
          evidence_file_id: ID,
          evidence_downloadable: true,
        };
      }),
    );
    renderWithProviders(
      <BankAccountQueue
        params={{}}
        first={{
          items: [
            account({ submitted_by: ME }),
            account({
              bank_account_id: '0190a000-0000-7000-8000-0000000000b2',
              status: 'pending_approval',
              verified_by: ME,
            }),
            account({
              bank_account_id: '0190a000-0000-7000-8000-0000000000b3',
              status: 'pending_approval',
              verified_by: THIRD,
            }),
          ],
        }}
        me={ME}
        roles={FIN}
        reauth="password"
      />,
    );
    const [own, verified, other] = screen.getAllByRole('article');
    expect(within(own!).queryByRole('button', { name: 'Belgeyi kontrol et' })).toBeNull();
    expect(within(own!).getByRole('button', { name: 'Reddet' })).toBeTruthy();
    expect(within(verified!).queryByRole('button', { name: 'Hesabı onayla' })).toBeNull();
    expect(within(verified!).getByText(/Kontrolü sen yaptın/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(within(other!).getByRole('button', { name: 'Hesabı onayla' }));
    await u.click(within(other!).getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    await u.type(within(other!).getByLabelText('Mevcut parolan'), 'parola-123');
    await u.click(within(other!).getAllByRole('button', { name: 'Hesabı onayla' }).at(-1)!);
    expect(await screen.findByText(/Hesap onaylandı/)).toBeTruthy();
    expect(sent.calls[0]!.body).toEqual({ reauth: { password: 'parola-123' } });
    // Satırda yalnız maskeli IBAN.
    expect(document.body.textContent).not.toMatch(/TR33\s?0006/);
  });

  it('alacaklının tarafı olan yöneticiye kanıt düğmesi yerine taraf notu (BE-258)', () => {
    renderWithProviders(
      <BankAccountQueue
        params={{}}
        first={{ items: [account({ evidence_file_state: 'clean', evidencePartyOnly: true })] }}
        me={ME}
        roles={FIN}
        reauth="totp"
      />,
    );
    expect(screen.getByRole('note').textContent).toBe(tr.partyErrors.forbidden);
    expect(screen.queryByRole('button', { name: 'Kanıt belgesini aç' })).toBeNull();
  });

  it('kanıt yalnız tıklanınca önbelleksiz açılır', async () => {
    server.use(
      getAdminDownloadBankAccountEvidenceMockHandler({
        url: 'https://s3.koro.example/kanit.pdf?sig=x',
        expires_at: '2026-10-26T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <BankAccountQueue
        params={{}}
        first={{ items: [account()] }}
        me={ME}
        roles={FIN}
        reauth="totp"
      />,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kanıt belgesini aç' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/kanit.pdf?sig=x'),
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });
});

const transfer = (over: Partial<TransferDetailView> = {}): TransferDetailView => ({
  transfer_id: '0190a000-0000-7000-8000-0000000000t1',
  collection_account_id: ID,
  status: 'unmatched',
  amount: 50000,
  currency: 'TRY',
  value_date: '2026-10-25',
  description: 'Odeme KORO-ABC123',
  bank_reference: 'B-1',
  entry_method: 'manual',
  entered_by: OTHER,
  created_at: '2026-10-25T08:00:00Z',
  sender_iban_masked: 'TR33 **** **** **** **** 8413 26',
  suggestions: [
    {
      order_id: ID,
      order_no: 'KORO-ABC123',
      order_status: 'awaiting_payment',
      amount_due_amount: 50000,
      match_confidence: 1,
    },
  ],
  ...over,
});

describe('TransferSteps (eşleştirme elle, iade dört göz)', () => {
  it('öneri seçilince bile referans kodu boş başlar; kod yazılınca anahtarla eşleştirilir', async () => {
    const sent = capture();
    server.use(
      getAdminMatchIncomingTransferMockHandler(async (info) => {
        await sent.take(info);
        return {
          transfer_id: 'x',
          status: 'matched',
          applied_amount: 50000,
          overpayment_refund_id: null,
          order: {
            order_id: ID,
            order_no: 'KORO-ABC123',
            status: 'paid',
            paid: true,
            paid_amount: 50000,
            due_amount: 0,
          },
          payment: {
            payment_id: ID,
            provider: 'bank_transfer',
            amount: 50000,
            status: 'captured',
            captured_at: '2026-10-26T08:00:00Z',
          },
        } satisfies MatchResultDTO;
      }),
    );
    renderWithProviders(<TransferSteps transfer={transfer()} me={ME} roles={FIN} reauth="totp" />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Sipariş KORO-ABC123 ile eşleştir' }));
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    const code = screen.getByLabelText('Havale açıklamasındaki referans kodu') as HTMLInputElement;
    expect(code.value).toBe('');
    await u.type(code, 'KORO-ABC123');
    await u.click(screen.getByRole('button', { name: 'Eşleştir' }));
    expect(await screen.findByText(/Havale eşleştirildi/)).toBeTruthy();
    expect(sent.calls[0]!.body).toEqual({ order_id: ID, expected_order_no: 'KORO-ABC123' });
    expect(sent.calls[0]!.key).toBeTruthy();
  });

  it('iade isteğini açan karar veremez; başkası onaylar', async () => {
    const returning = transfer({
      status: 'return_requested',
      suggestions: [],
      return: {
        requested_by: ME,
        reason: 'Yanlış hesap',
        target_iban_masked: 'TR33 **** **** **** **** 8413 26',
      },
    });
    const { unmount } = renderWithProviders(
      <TransferSteps transfer={returning} me={ME} roles={FIN} reauth="totp" />,
    );
    expect(screen.queryByRole('button', { name: 'İadeyi onayla' })).toBeNull();
    expect(screen.getByText(/ikinci bir finans yöneticisinin onayı bekleniyor/)).toBeTruthy();
    unmount();

    const sent = capture();
    server.use(
      getAdminApproveIncomingTransferReturnMockHandler(async (info) => {
        await sent.take(info);
        return { ...transfer(), status: 'return_approved' } as never;
      }),
    );
    renderWithProviders(
      <TransferSteps
        transfer={{ ...returning, return: { ...returning.return, requested_by: OTHER } }}
        me={ME}
        roles={FIN}
        reauth="totp"
      />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'İadeyi onayla' }));
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    await u.type(screen.getByLabelText('Doğrulama kodu'), '654321');
    await u.click(screen.getAllByRole('button', { name: 'İadeyi onayla' }).at(-1)!);
    expect(await screen.findByText('İade onaylandı; EFT yapılabilir.')).toBeTruthy();
    expect(sent.calls[0]!.body).toEqual({ decision: 'approved', reauth: { totp_code: '654321' } });
  });
});

const PAYEE = '0190a000-0000-7000-8000-0000000000b1';
const LINE_A = '0190a000-0000-7000-8000-0000000000c1';
const LINE_B = '0190a000-0000-7000-8000-0000000000c2';

const adminPayee = (over: Partial<AdminPayeeDTO> = {}): AdminPayeeDTO => ({
  payee_id: PAYEE,
  org_id: ID,
  org_name: 'Örnek Kulübü',
  org_kind: 'club',
  status: 'active',
  is_default: true,
  invoicing_capability: 'cannot_issue',
  payout_method: 'bank_eft',
  legal_party: {
    party_id: ID,
    title: 'Örnek Vakfı',
    legal_type: 'foundation',
    status: 'verified',
  },
  approved_account: {
    bank_account_id: ID,
    iban_masked: 'TR33 **** **** **** **** 8413 26',
  },
  created_at: '2026-10-01T08:00:00Z',
  updated_at: '2026-10-01T08:00:00Z',
  valid_from: '2026-10-01',
  ...over,
});

describe('Alacak tahsilatı (BE-129: alacaklı araması + açık alacak kalemi seçimi)', () => {
  it('kalem kimliği elle yazılmaz; arama POST gövdesinde, seçilen kalem anahtarla gönderilir', async () => {
    const searches: { url: URL; body: unknown }[] = [];
    const receivableUrls: string[] = [];
    const sent = capture();
    server.use(
      getAdminQueryPayeesMockHandler(async ({ request }) => {
        searches.push({ url: new URL(request.url), body: await request.clone().json() });
        return { items: [adminPayee()] };
      }),
      getAdminListPayeeReceivablesMockHandler(({ request }) => {
        receivableUrls.push(new URL(request.url).pathname);
        return {
          items: [
            {
              line_id: LINE_A,
              order_id: ID,
              order_no: 'KORO-AAA111',
              payout_id: ID,
              amount: 12000,
              currency: 'TRY',
            },
            {
              line_id: LINE_B,
              order_id: ID,
              order_no: 'KORO-BBB222',
              payout_id: ID,
              amount: 30000,
              currency: 'TRY',
            },
          ],
          total_amount: 42000,
          currency: 'TRY',
        };
      }),
      getAdminCreateReceivableCollectionMockHandler(async (info) => {
        await sent.take(info);
        return { collection_id: ID, status: 'requested' } as unknown as ReceivableCollectionDTO;
      }),
    );
    renderWithProviders(<TransferSteps transfer={transfer()} me={ME} roles={FIN} reauth="totp" />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Alacak tahsilatına ayır' }));
    expect(screen.queryByLabelText('Kalem kimliği')).toBeNull();
    await u.type(screen.getByLabelText('Unvan ya da vergi numarası'), 'Örnek');
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    await u.click(await screen.findByRole('button', { name: 'Bu alacaklıyı seç' }));
    expect(await screen.findByText(/Toplam açık alacak: .*420,00/)).toBeTruthy();
    // Satırda maskeli IBAN dahil hesap bilgisi yok.
    expect(document.body.textContent).not.toMatch(/\*\*\*\*/);
    await u.click(screen.getByLabelText(/Sipariş KORO-BBB222/));
    await u.click(screen.getAllByRole('button', { name: 'Alacak tahsilatına ayır' }).at(-1)!);
    expect(
      await screen.findByText('Alacak tahsilatı talebi açıldı; ikinci onay bekleniyor.'),
    ).toBeTruthy();
    expect(searches[0]!.url.search).toBe('');
    expect(searches[0]!.body).toEqual({ q: 'Örnek', limit: 25 });
    expect(receivableUrls[0]).toMatch(new RegExp(`/admin/payees/${PAYEE}/receivables$`));
    expect(sent.calls[0]!.body).toEqual({
      incoming_transfer_id: '0190a000-0000-7000-8000-0000000000t1',
      order_line_id: LINE_B,
    });
    expect(sent.calls[0]!.key).toBeTruthy();
  });

  it('alacaklı listesi alacaklı sayfasına bağlanır; hesap bilgisi taşımaz', () => {
    renderWithProviders(
      <PayeeListView
        params={{}}
        first={{
          items: [
            {
              payee_id: PAYEE,
              org_id: ID,
              org_name: 'Örnek Kulübü',
              org_kind: 'club',
              status: 'active',
              title: 'Örnek Vakfı',
            },
          ],
        }}
      />,
    );
    const link = screen.getByRole('link', { name: 'Örnek Vakfı' });
    expect(link.getAttribute('href')).toBe(`/admin/finans/kuruluslar/${ID}/alacaklilar/${PAYEE}`);
    expect(screen.getByText(/Örnek Kulübü \(Kulüp\)/)).toBeTruthy();
  });
});

describe('Gelen havale dekontu (BE-129)', () => {
  it('dekont yalnız tıklanınca önbelleksiz açılır', async () => {
    server.use(
      getAdminDownloadIncomingTransferReceiptMockHandler({
        url: 'https://s3.koro.example/dekont.pdf?sig=x',
        expires_at: '2026-10-26T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<TransferReceiptDownload transferId={ID} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dekontu indir' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/dekont.pdf?sig=x'),
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });
});

const refundRequest = (
  over: Parameters<typeof refundRequestDto>[0] = {},
): RefundRequestDetailView =>
  toRefundRequestDetailView({
    ...refundRequestDto({ requested_by: OTHER, ...over }),
    line_refundable_amount: 0,
    payments: [{ payment_id: ID, available_amount: 500000 }],
  });

describe('Alıcının iade talebine karar (WEB-024; Q-29, dört göz)', () => {
  it('talebi açan (alıcı şirketin yöneticisi olarak) hiçbir adımı görmez; kimin karar vereceği yazılır', () => {
    renderWithProviders(
      <RefundRequestDecision request={refundRequest({ requested_by: ME })} me={ME} roles={FIN} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/alıcı şirketin yöneticisi olarak sen açtın/)).toBeTruthy();
    expect(screen.queryByText(tr.admin.finance.refundRequests.acceptEffect)).toBeNull();
  });

  it('karar finans ve platform yöneticisinde; diğer rollere adım yok', () => {
    const { unmount } = renderWithProviders(
      <RefundRequestDecision request={refundRequest()} me={ME} roles={['platform_admin']} />,
    );
    expect(screen.getByText(tr.admin.finance.refundRequests.acceptEffect)).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'İncelemeye al',
      'Talebi kabul et',
      'Talebi reddet',
    ]);
    unmount();
    renderWithProviders(
      <RefundRequestDecision request={refundRequest()} me={ME} roles={['support']} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('incelemeye alma onay adımından sonra; incelemedeki talepte yalnız kabul ve ret', async () => {
    const reviewed = vi.fn();
    server.use(
      getAdminReviewRefundRequestMockHandler(() => {
        reviewed();
        return refundRequestDto({ status: 'in_review' });
      }),
    );
    const { unmount } = renderWithProviders(
      <RefundRequestDecision request={refundRequest()} me={ME} roles={FIN} />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'İncelemeye al' }));
    expect(reviewed).not.toHaveBeenCalled();
    await u.click(screen.getByRole('button', { name: 'İncelemeye al' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(reviewed).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Talep incelemeye alındı; alıcıya bildirildi.')).toBeTruthy();
    unmount();
    renderWithProviders(
      <RefundRequestDecision
        request={refundRequest({ status: 'in_review' })}
        me={ME}
        roles={FIN}
      />,
    );
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Talebi kabul et',
      'Talebi reddet',
    ]);
  });

  it('kabul: açık onay kutusu; tutar formda yok; boş alanlar gövdeye girmez; anahtar zorunlu', async () => {
    const sent = capture();
    server.use(
      getAdminAcceptRefundRequestMockHandler(async (info) => {
        await sent.take(info);
        return refundRequestDto({ status: 'accepted', refund_id: ID });
      }),
    );
    renderWithProviders(<RefundRequestDecision request={refundRequest()} me={ME} roles={FIN} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Talebi kabul et' }));
    expect(
      screen.getByText(
        /TR33 \*\*\*\* .* 8413 26 hesabına ₺1\.250,50 tutarında iade kaydı açılacak/,
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Kaynak ödeme')).toBeNull();
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    expect(screen.queryByLabelText(/Tutar/)).toBeNull();
    const iban = screen.getByLabelText('Farklı hedef IBAN');
    expect(iban.getAttribute('autocomplete')).toBe('off');
    await u.type(iban, 'TR34 0006 1005 1978 6457 8413 26');
    await u.click(screen.getAllByRole('button', { name: 'Talebi kabul et' }).at(-1)!);
    expect((await screen.findAllByText(IBAN_INVALID)).length).toBeGreaterThan(0);
    expect(sent.calls).toHaveLength(0);
    await u.clear(iban);
    await u.selectOptions(screen.getByLabelText('Kaynak ödeme'), ID);
    await u.click(screen.getAllByRole('button', { name: 'Talebi kabul et' }).at(-1)!);
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1));
    expect(sent.calls[0]!.body).toEqual({ payment_id: ID });
    expect(sent.calls[0]!.key).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(
      await screen.findByText(
        'Talep kabul edildi; iade kaydı açıldı ve başka bir finans yöneticisinin onayını bekliyor.',
      ),
    ).toBeTruthy();
  });

  it('ret: gerekçenin alıcıya aynen gideceği onay kutusunda; gövde yalnız gerekçe', async () => {
    const sent = capture();
    server.use(
      getAdminRejectRefundRequestMockHandler(async (info) => {
        await sent.take(info);
        return refundRequestDto({ status: 'rejected' });
      }),
    );
    renderWithProviders(<RefundRequestDecision request={refundRequest()} me={ME} roles={FIN} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Talebi reddet' }));
    expect(
      screen.getByText(/Ret gerekçesi alıcıya aynen gösterilir ve e-postayla gönderilir/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Ret gerekçesi')).toBeNull();
    await u.click(
      screen.getByLabelText(
        'Gerekçenin alıcıya aynen gideceğini ve reddin geri alınamayacağını anladım.',
      ),
    );
    await u.type(screen.getByLabelText('Ret gerekçesi'), 'Teslim kanıtı satıcıda mevcut.');
    await u.click(screen.getAllByRole('button', { name: 'Talebi reddet' }).at(-1)!);
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1));
    expect(sent.calls[0]!.body).toEqual({ reason: 'Teslim kanıtı satıcıda mevcut.' });
  });
});

it('havale araması seçili durumu korur, tek liste gösterir ve arama temizlenebilir', async () => {
  const sent = capture();
  server.use(
    getAdminQueryIncomingTransfersMockHandler(async (info) => {
      await sent.take(info);
      return { items: [] };
    }),
  );
  const t = tr.admin.finance.transfers;
  renderWithProviders(<TransferSearch status="unmatched" first={{ items: [] }} />);
  const user = userEvent.setup();
  const field = screen.getByRole('textbox', { name: t.search.q });
  await user.type(field, 'ornek');
  await user.click(screen.getByRole('button', { name: t.search.submit }));
  expect(await screen.findByRole('heading', { name: t.search.results })).toBeTruthy();
  expect(sent.calls[0]?.body).toMatchObject({ q: 'ornek', status: 'unmatched' });
  expect(screen.getAllByText(t.empty)).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: t.search.clear }));
  expect(screen.queryByRole('heading', { name: t.search.results })).toBeNull();
  expect((field as HTMLInputElement).value).toBe('');
  expect(screen.getByText(t.empty)).toBeTruthy();
});
