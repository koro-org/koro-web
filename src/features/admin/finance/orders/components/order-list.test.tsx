// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { OrderListView } from './order-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

it.each(['tr', 'en'] as const)(
  'itirazlı sipariş yoksa seçimi ve filtre temizlemeyi gösterir (%s)',
  (locale) => {
    const messages = locale === 'tr' ? tr : en;
    const t = messages.admin.finance.orders;
    renderWithProviders(<OrderListView params={{ status: ['disputed'] }} first={{ items: [] }} />, {
      locale,
    });
    expect(
      screen.getByText(
        t.emptyStatus.replace('{status}', messages.purchases.orderStatuses.disputed),
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: t.clear }).getAttribute('href')).toBe(
      ADMIN_PATHS.finance.orders,
    );
    expect(screen.queryByText(t.empty)).toBeNull();
  },
);
it('referans aramasında liste filtrelerini sıfırlamaz', () => {
  renderWithProviders(<OrderListView params={{ order_no: 'ABC' }} first={{ items: [] }} />);
  expect(screen.getByText(tr.admin.finance.orders.missingReference)).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});
