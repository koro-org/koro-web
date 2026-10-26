// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetOrgPayoutMockHandler } from '@/lib/api/generated/endpoints/ledger/ledger.msw';
import type { PayoutDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { PayoutDetails } from './components/payout-details';
import { toPayoutView } from './view';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeEach(() => vi.mocked(hardNavigate).mockReset());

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
  receipt_url: RECEIPT,
  receipt_url_expires_at: '2026-11-20T09:05:00Z',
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
  it('görünüm modeli dekontun imzalı adresini taşımaz', () => {
    const view = toPayoutView(payout());
    expect(JSON.stringify(view)).not.toContain('X-Amz-Signature');
    expect(view.hasReceipt).toBe(true);
    expect(toPayoutView(payout({ receipt_url: undefined, status: 'approved' })).hasReceipt).toBe(
      false,
    );
  });

  it('tutar Go’nun; dekont yalnız tıklanınca önbelleksiz yeniden okunur ve açılır', async () => {
    server.use(getGetOrgPayoutMockHandler(() => payout()));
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
    fetchSpy.mockRestore();
  });
});
