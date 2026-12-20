// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { formatMoney } from '@/lib/money';
import { renderWithProviders } from '@/test/render';

import { PayeeSummary } from './payee-summary';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

it('bekleyen ödeme toplamın içindedir, ödenen ve borç ayrı gösterilir', () => {
  renderWithProviders(
    <PayeeSummary
      payee={{
        payee_id: 'p1',
        partyId: 'org',
        title: 'Üniversite Vakfı',
        status: 'active',
        is_default: true,
        payout_method: 'bank_eft',
        invoicing_capability: 'can_issue',
        valid_from: '2026-01-01T00:00:00Z',
      }}
      balance={{
        currency: 'TRY',
        payable_amount: 10000,
        pending_payout_amount: 2500,
        paid_out_amount: 3200,
        receivable_amount: 150,
      }}
    />,
  );
  const amount = (term: string) => screen.getByText(term).nextElementSibling?.textContent;
  expect(amount('Toplam ödenecek')).toBe(formatMoney(10000));
  expect(amount('Bunun içinde onay veya transfer bekleyen')).toBe(formatMoney(2500));
  expect(amount('Bugüne kadar ödenen')).toBe(formatMoney(3200));
  expect(amount('Koro’ya borç')).toBe(formatMoney(150));
});
