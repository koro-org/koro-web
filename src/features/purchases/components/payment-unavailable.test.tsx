// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OrderDTO } from '@/lib/api/generated/model';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { OrderDetail } from './order-detail';

const current = vi.hoisted(() => ({ locale: 'tr' as 'tr' | 'en' }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({
      locale: current.locale,
      messages: current.locale === 'en' ? en : tr,
      namespace: namespace as never,
    }),
}));

const { PaymentUnavailable } = await import('./payment-instructions');

const TEXT = {
  tr: 'Satıcının banka hesabı şu an geçerli değil. Daha önce aldığın hesap bilgisine havale yapma; güncel bilgi hazır olunca burada görünür.',
  en: 'The seller’s bank account is not valid right now. Don’t send a transfer to account details you received earlier; the current details will appear here when they are ready.',
};

const shown = async (code?: string) => {
  renderWithProviders(<>{await resolveServerTree(<PaymentUnavailable code={code} />)}</>);
  return screen.getByRole('status').textContent;
};

beforeEach(() => {
  current.locale = 'tr';
});

describe('satıcının hesabı geçersiz (WEB-233)', () => {
  it.each(['catalog.payee_not_active', 'parties.no_approved_account'])(
    '%s: havale bilgileri sayfası eski hesaba ödememeyi söyler',
    async (code) => {
      expect(await shown(code)).toBe(TEXT.tr);
    },
  );

  it('İngilizcesi aynı anlamda', async () => {
    current.locale = 'en';
    expect(await shown('catalog.payee_not_active')).toBe(TEXT.en);
  });

  it('öteki kodların metni değişmez', async () => {
    expect(await shown('payments.no_active_collection_account')).toBe(
      tr.errors.payments.no_active_collection_account,
    );
  });

  it('kodsuz ya da çevirisi olmayan rette genel açıklama', async () => {
    expect(await shown('bilinmeyen.kod')).toBe(tr.purchases.payment.unavailable);
  });

  it('sipariş sayfası aynı metni yazar, havale bilgileri bağlantısı yerinde', () => {
    const order: OrderDTO = {
      view: 'buyer',
      order_id: '0190a000-0000-7000-8000-0000000000b1',
      order_no: 'KR-2026-000201',
      status: 'awaiting_payment',
      direct_payments_status: 'unavailable',
      currency: 'TRY',
      placed_at: '2026-12-01T09:00:00Z',
      expires_at: '2026-12-04T12:30:00Z',
      payable_amount: 120000,
      lines: [],
    };
    renderWithProviders(
      <OrderDetail
        order={order}
        admin={false}
        suspended={false}
        paymentHref="/odeme"
        refundHref="/iade"
        offeringsHref="/paketler"
      />,
    );
    expect(screen.getByText(TEXT.tr)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: tr.purchases.order.next.paymentInfo }).getAttribute('href'),
    ).toBe('/odeme');
  });
});
