// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminApproveBankAccountMockHandler,
  getAdminDownloadBankAccountEvidenceMockHandler,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import {
  getAdminApproveIncomingTransferReturnMockHandler,
  getAdminApproveRefundMockHandler,
  getAdminCreateRefundMockHandler,
  getAdminMatchIncomingTransferMockHandler,
} from '@/lib/api/generated/endpoints/payments/payments.msw';
import type { MatchResultDTO, RefundDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import tr from '@/messages/tr.json';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { BankAccountQueue } from './bank-accounts/components/bank-account-queue';
import { PayoutSteps } from './payouts/components/payout-steps';
import { CreateRefundForm } from './refunds/components/create-refund-form';
import { RefundCard } from './refunds/components/refund-card';
import { TransferSteps } from './transfers/components/transfer-steps';
import type { BankAccountAdminRow, PayoutAdminView, RefundView, TransferDetailView } from './view';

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
    expect(screen.getByText(/onay ikinci bir finans yöneticisini bekliyor/)).toBeTruthy();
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

  it('platform yöneticisi iadeyi görür ama onay düğmesi görmez (onay yalnız fin)', () => {
    renderWithProviders(
      <RefundCard
        refund={refund()}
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
    const iban = screen.getByLabelText("Alıcının IBAN'ı");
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
  ...over,
});

describe('PayoutSteps (dört göz + erken EFT)', () => {
  it('oluşturan onay düğmesi görmez', () => {
    renderWithProviders(
      <PayoutSteps payout={payout({ created_by: ME })} me={ME} roles={FIN} reauth="totp" />,
    );
    expect(screen.queryByRole('button', { name: 'Hakedişi onayla' })).toBeNull();
    expect(screen.getByText(/onay ikinci bir finans yöneticisini bekliyor/)).toBeTruthy();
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
    await u.click(screen.getByRole('button', { name: "EFT'yi kaydet" }));
    await u.click(screen.getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    const paidAt = screen.getByLabelText('Paranın bankadan çıkışı');
    expect(screen.queryByText(/dört göz tamamlanmadan/)).toBeNull();
    // 26 Ekim 11:00 İstanbul = 08:00Z, onaydan (09:00Z) önce.
    await u.type(paidAt, '2026-10-26T11:00');
    expect(await screen.findByText(/dört göz tamamlanmadan yapılmış/)).toBeTruthy();
    await u.clear(paidAt);
    await u.type(paidAt, '2026-10-26T13:00');
    await vi.waitFor(() => expect(screen.queryByText(/dört göz tamamlanmadan/)).toBeNull());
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
  ...over,
});

describe('BankAccountQueue (dört göz, kanıt)', () => {
  it('başvuran kontrol edemez, 1. göz onaylayamaz; başka biri onaylar', async () => {
    const sent = capture();
    server.use(
      getAdminApproveBankAccountMockHandler(async (info) => {
        await sent.take(info);
        return { ...account(), status: 'approved', evidence_file_id: ID };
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
    expect(within(own!).queryByRole('button', { name: 'Kontrol et (1. göz)' })).toBeNull();
    expect(within(own!).getByRole('button', { name: 'Reddet' })).toBeTruthy();
    expect(within(verified!).queryByRole('button', { name: 'Onayla (2. göz)' })).toBeNull();
    expect(within(verified!).getByText(/Kontrolü sen yaptın/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(within(other!).getByRole('button', { name: 'Onayla (2. göz)' }));
    await u.click(within(other!).getByLabelText('Bu adımın geri alınamayacağını anladım.'));
    await u.type(within(other!).getByLabelText('Mevcut parolan'), 'parola-123');
    await u.click(within(other!).getAllByRole('button', { name: 'Onayla (2. göz)' }).at(-1)!);
    expect(await screen.findByText(/Hesap onaylandı/)).toBeTruthy();
    expect(sent.calls[0]!.body).toEqual({ reauth: { password: 'parola-123' } });
    // Satırda yalnız maskeli IBAN.
    expect(document.body.textContent).not.toMatch(/TR33\s?0006/);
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
    const code = screen.getByLabelText('Siparişin referans kodu') as HTMLInputElement;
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
    expect(screen.getByText(/onay ikinci bir finans yöneticisini bekliyor/)).toBeTruthy();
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
