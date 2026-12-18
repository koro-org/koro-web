// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HttpHandler } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAdminRevealPayoutIbanMockHandler } from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import { getAdminRevealBankAccountIbanMockHandler } from '@/lib/api/generated/endpoints/parties/parties.msw';
import {
  getAdminRevealCollectionAccountIbanMockHandler,
  getAdminRevealIncomingTransferIbanMockHandler,
  getAdminRevealRefundIbanMockHandler,
} from '@/lib/api/generated/endpoints/payments/payments.msw';
import type { IBANRevealDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { encodeHeaderText } from '../break-glass';
import { IbanReveal, type IbanRevealTarget, REVEAL_SECONDS } from './components/iban-reveal';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

/**
 * "IBAN'ı göster" (Q-27, BE-129): rol ipucu, gerekçe başlığı (RFC 8187), numaranın yalnız bileşen belleğinde kalması
 * (sorgu/mutation önbelleği, tarayıcı deposu, adres yok), 60 sn / Gizle / `pagehide` ile silinmesi, kopyala ve
 * gösterme ucunun hataları.
 */
const T = tr.admin.finance.ibanReveal;
const ID = '0190a000-0000-7000-8000-0000000000f1';
const IBAN = 'TR330006100519786457841326';
const GROUPED = 'TR33 0006 1005 1978 6457 8413 26';
const MASKED = 'TR33 **** **** **** **** 8413 26';
const REASON = "Hakediş EFT'sini bankada yazacağım (Şubat)";
const FIN = ['finance_admin'];
const ANSWER: IBANRevealDTO = { iban: IBAN, iban_masked: MASKED };

afterEach(() => {
  vi.useRealTimers();
});

type Seen = { url: string; reason: string | null };

function recordInto(seen: Seen[]) {
  return ({ request }: { request: Request }) => {
    seen.push({ url: request.url, reason: request.headers.get('X-Koro-Access-Reason') });
    return ANSWER;
  };
}

async function reveal(u: ReturnType<typeof userEvent.setup>, reason = REASON) {
  await u.click(screen.getByRole('button', { name: T.show }));
  await u.type(screen.getByLabelText(T.reason), reason);
  await u.click(screen.getByRole('button', { name: T.submit }));
}

describe('IbanReveal', () => {
  it('düğme yalnız finans/platform yöneticisi ipucunda (karar Go’da)', () => {
    const { unmount } = renderWithProviders(
      <IbanReveal target={{ kind: 'payout', id: ID }} roles={['support', 'dpo']} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    unmount();
    renderWithProviders(
      <IbanReveal target={{ kind: 'payout', id: ID }} roles={['platform_admin']} />,
    );
    expect(screen.getByRole('button', { name: T.show })).toBeTruthy();
  });

  it('gerekçeyle bir kez ister; numara yalnız bileşende, önbellek/depo/adres yok; kopyala ve gizle', async () => {
    const seen: Seen[] = [];
    server.use(getAdminRevealPayoutIbanMockHandler(recordInto(seen)));
    const { client } = renderWithProviders(
      <IbanReveal target={{ kind: 'payout', id: ID }} roles={FIN} />,
    );
    const u = userEvent.setup();
    await reveal(u);
    expect(await screen.findByText(GROUPED)).toBeTruthy();
    expect(seen).toHaveLength(1);
    expect(new URL(seen[0]!.url).pathname).toBe(`/api/v1/admin/payouts/${ID}/iban`);
    // Gerekçe RFC 8187 UTF-8 başlığında (Türkçe korunur); adreste yok.
    expect(seen[0]!.reason).toBe(encodeHeaderText(REASON));
    expect(seen[0]!.url).not.toContain('reason');
    // Gerekçe formu kapandı; gerekçe ekranda kalmaz.
    expect(screen.queryByLabelText(T.reason)).toBeNull();
    expect(screen.queryByDisplayValue(REASON)).toBeNull();
    expect(screen.getByText(T.hidesIn.replace('{seconds}', String(REVEAL_SECONDS)))).toBeTruthy();
    // Sorgu/mutation önbelleği, tarayıcı deposu, adres çubuğu: hiçbirinde numara yok.
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(client.getMutationCache().getAll()).toEqual([]);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(IBAN);

    await u.click(screen.getByRole('button', { name: T.copy }));
    expect(await navigator.clipboard.readText()).toBe(IBAN);
    expect(screen.getByRole('status').textContent).toBe(T.copied);

    await u.click(screen.getByRole('button', { name: T.hide }));
    expect(screen.queryByText(GROUPED)).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(T.hidden);
    // Yeniden görmek yeni gerekçe ister.
    await u.click(screen.getByRole('button', { name: T.show }));
    expect((screen.getByLabelText(T.reason) as HTMLInputElement).value).toBe('');
    expect(seen).toHaveLength(1);
  });

  it(`${REVEAL_SECONDS} saniye sonra kendiliğinden gizlenir`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(getAdminRevealRefundIbanMockHandler(ANSWER));
    renderWithProviders(<IbanReveal target={{ kind: 'refund', id: ID }} roles={FIN} />);
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await reveal(u);
    expect(await screen.findByText(GROUPED)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText(/saniye sonra gizlenecek/).textContent).toMatch(/^(49|50) /);
    expect(screen.getByText(GROUPED)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(REVEAL_SECONDS * 1000));
    expect(screen.queryByText(GROUPED)).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(T.expired);
    expect(screen.getByRole('button', { name: T.show })).toBeTruthy();
  });

  it('sayfadan çıkışta (pagehide, bfcache) ve bileşen kalkınca silinir', async () => {
    server.use(getAdminRevealCollectionAccountIbanMockHandler(ANSWER));
    const { unmount } = renderWithProviders(
      <IbanReveal target={{ kind: 'collectionAccount', id: ID }} roles={FIN} />,
    );
    const u = userEvent.setup();
    await reveal(u);
    expect(await screen.findByText(GROUPED)).toBeTruthy();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(screen.queryByText(GROUPED)).toBeNull();
    await reveal(u);
    expect(await screen.findByText(GROUPED)).toBeTruthy();
    unmount();
    expect(document.body.textContent).not.toContain(GROUPED);
  });

  it('kısa gerekçe istek göndermez (Go 10–500 karakter)', async () => {
    renderWithProviders(<IbanReveal target={{ kind: 'payout', id: ID }} roles={FIN} />);
    const u = userEvent.setup();
    await reveal(u, 'kısa');
    expect(screen.getAllByText(tr.forms.errors.tooShort).length).toBeGreaterThan(0);
    expect(screen.queryByText(GROUPED)).toBeNull();
  });

  it.each<
    [string, IbanRevealTarget, string, (record: ReturnType<typeof recordInto>) => HttpHandler]
  >([
    [
      'banka hesabı',
      { kind: 'bankAccount', id: ID },
      `/api/v1/admin/bank-accounts/${ID}/iban`,
      (r) => getAdminRevealBankAccountIbanMockHandler(r),
    ],
    [
      'tahsilat hesabı',
      { kind: 'collectionAccount', id: ID },
      `/api/v1/admin/collection-accounts/${ID}/iban`,
      (r) => getAdminRevealCollectionAccountIbanMockHandler(r),
    ],
    [
      'havalenin göndericisi',
      { kind: 'transfer', id: ID, field: 'sender' },
      `/api/v1/admin/incoming-transfers/${ID}/iban?field=sender`,
      (r) => getAdminRevealIncomingTransferIbanMockHandler(r),
    ],
    [
      'havale iadesinin hedefi',
      { kind: 'transfer', id: ID, field: 'return_target' },
      `/api/v1/admin/incoming-transfers/${ID}/iban?field=return_target`,
      (r) => getAdminRevealIncomingTransferIbanMockHandler(r),
    ],
    [
      'iade',
      { kind: 'refund', id: ID },
      `/api/v1/admin/refunds/${ID}/iban`,
      (r) => getAdminRevealRefundIbanMockHandler(r),
    ],
  ])('%s: kendi gösterme ucu', async (_, target, path, handler) => {
    const seen: Seen[] = [];
    server.use(handler(recordInto(seen)));
    renderWithProviders(<IbanReveal target={target} roles={FIN} />);
    await reveal(userEvent.setup());
    expect(await screen.findByText(GROUPED)).toBeTruthy();
    const url = new URL(seen[0]!.url);
    expect(`${url.pathname}${url.search}`).toBe(path);
    expect(seen[0]!.reason).toBe(encodeHeaderText(REASON));
  });

  it.each([
    [429, 'rate_limited', T.errors.rateLimited],
    [403, 'forbidden', tr.partyErrors.forbidden],
    [404, 'not_found', T.errors.notFound],
    [422, 'validation_failed', T.errors.reason],
  ])('%i %s → anlamlı ileti, numara yok', async (status, code, message) => {
    server.use(problem('get', '/api/v1/admin/refunds/:refundId/iban', { status, code }));
    renderWithProviders(<IbanReveal target={{ kind: 'refund', id: ID }} roles={FIN} />);
    await reveal(userEvent.setup());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText(GROUPED)).toBeNull();
    // Form açık kalır (gerekçe düzeltilip yeniden denenebilir).
    expect(screen.getByLabelText(T.reason)).toBeTruthy();
  });
});
