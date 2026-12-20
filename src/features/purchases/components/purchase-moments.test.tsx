// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import type { OrderDTO, PaymentInstructionsDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { salesPhase } from '../moments';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
}));

const { PlacedOrders } = await import('./placed-orders');
const { PaymentInstructions } = await import('./payment-instructions');

/** 4 Aralık 2026 15:30 Türkiye saati (UTC+3). */
const DUE = '2026-12-04T12:30:00Z';
const DUE_TEXT = '4 Aralık 2026 15:30 (Türkiye saati)';

describe('satış penceresi (WEB-179 E12)', () => {
  const now = Date.parse('2027-05-08T10:00:00Z');
  it.each([
    [{}, 'open'],
    [{ sales_start_at: '2027-05-08T11:00:00Z' }, 'before'],
    [{ sales_start_at: '2027-05-08T10:00:00Z' }, 'open'],
    [{ sales_end_at: '2027-05-08T10:00:00Z' }, 'after'],
    [{ sales_start_at: '2027-05-01T11:00:00Z', sales_end_at: '2027-05-12T09:30:00Z' }, 'open'],
    [{ sales_start_at: 'okunamaz' }, 'open'],
  ] as const)('%j → %s', (sales, phase) => {
    expect(salesPhase(sales, now)).toBe(phase);
  });
});

describe('son ödeme anı (WEB-179 E12)', () => {
  it('sipariş sonucu ve havale talimatı aynı gün, saat ve saat dilimini yazar', async () => {
    const order: OrderDTO = {
      view: 'buyer',
      order_id: '0190a000-0000-7000-8000-0000000000b1',
      order_no: 'KR-2026-000201',
      status: 'awaiting_payment',
      currency: 'TRY',
      placed_at: '2026-12-01T09:00:00Z',
      expires_at: DUE,
      payable_amount: 120000,
      lines: [],
    };
    const instructions: PaymentInstructionsDTO = {
      reference_code: 'KR-2026-000201',
      amount_due_amount: 120000,
      currency: 'TRY',
      iban: 'TR000000000000000000000000',
      holder_name: 'Örnek Hesap',
      bank_name: 'Örnek Banka',
      expires_at: DUE,
      instructions_tr: 'Açıklamaya referans kodunu yaz.',
    };
    renderWithProviders(
      <>
        <PlacedOrders orgId="0190a000-0000-7000-8000-00000000c001" orders={[order]} />
        {await resolveServerTree(<PaymentInstructions instructions={instructions} />)}
      </>,
    );
    expect(screen.getByRole('heading', { level: 2, name: /ödemen gerekiyor/ }).textContent).toBe(
      `₺1.200,00 ödemen gerekiyor; son ödeme ${DUE_TEXT}.`,
    );
    expect(screen.getByText('Son ödeme').nextElementSibling?.textContent).toBe(DUE_TEXT);
  });
});
