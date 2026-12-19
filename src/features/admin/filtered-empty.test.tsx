// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { InvoiceQueue } from './finance/invoices/components/invoice-queue';
import { DsrQueue } from './privacy/dsr/components/dsr-queue';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const clear = { name: tr.koro.panelSayfa.clearFilters };
const shared = { me: 'me', first: { items: [] } };

it('ikinci onay ve düzeltme filtrelerini birlikte kaldırır', () => {
  renderWithProviders(
    <DsrQueue {...shared} params={{ status: 'awaiting_second_approval', type: 'rectification' }} />,
  );
  expect(screen.getByText('İkinci onayı bekleyen düzeltme başvurusu yok.')).toBeTruthy();
  expect(screen.getByRole('link', clear).getAttribute('href')).toBe(ADMIN_PATHS.dataRequests);
});

it('planlanan komisyon faturaları için filtreleri tek bağlantıyla temizler', () => {
  renderWithProviders(
    <InvoiceQueue
      {...shared}
      roles={['finance_admin']}
      params={{ status: 'planned', kind: 'commission' }}
    />,
  );
  expect(screen.getByText('Planlanan komisyon faturası yok.')).toBeTruthy();
  expect(screen.getByRole('link', clear).getAttribute('href')).toBe(ADMIN_PATHS.finance.invoices);
});

it('filtresiz listelerde temizleme bağlantısı göstermez', () => {
  renderWithProviders(
    <>
      <DsrQueue {...shared} params={{}} />
      <InvoiceQueue {...shared} roles={['finance_admin']} params={{}} />
    </>,
  );
  expect(screen.getByText(tr.admin.privacy.dsr.empty)).toBeTruthy();
  expect(screen.getByText(tr.admin.finance.invoices.empty)).toBeTruthy();
  expect(screen.queryByRole('link', clear)).toBeNull();
});
