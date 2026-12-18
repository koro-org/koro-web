// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { pickOption } from '@/test/combobox';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { CompanyRow } from './components/company-row';
import { SectorFilter } from './components/sector-filter';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const OPTIONS = [
  { value: 'software', label: 'Bilişim ve yazılım' },
  { value: 'energy', label: 'Enerji' },
];
const filter = (value?: string) => (
  <SectorFilter
    path="/sirketler"
    query={{ ara: 'acme', ...(value ? { sektor: value } : {}) }}
    name="sektor"
    label="Sektör"
    all="Tüm sektörler"
    value={value}
    options={OPTIONS}
  />
);

beforeEach(() => navigationMock.router.push.mockClear());

describe('SectorFilter (şirketler listesi; WEB-129)', () => {
  it('sunucu HTML’i JS’siz çalışan <select>', () => {
    const html = renderToString(
      <NextIntlClientProvider locale="tr" messages={tr}>
        {filter('energy')}
      </NextIntlClientProvider>,
    );
    expect(html).toMatch(/<select[^>]*name="sektor"/);
    expect(html).toMatch(/<option value="energy" selected="">Enerji<\/option>/);
  });

  it('seçim öteki süzgeçleri koruyan adrese gider; değer formda gizli alanla taşınır', async () => {
    const { container } = renderWithProviders(filter('energy'));
    expect(container.querySelector('input[type="hidden"]')?.getAttribute('value')).toBe('energy');
    const user = userEvent.setup();
    await pickOption(user, 'Sektör', 'yazilim', 'Bilişim ve yazılım');
    expect(navigationMock.router.push).toHaveBeenLastCalledWith({
      pathname: '/sirketler',
      query: { ara: 'acme', sektor: 'software' },
    });
    await pickOption(user, 'Sektör', 'tüm', 'Tüm sektörler');
    expect(navigationMock.router.push).toHaveBeenLastCalledWith({
      pathname: '/sirketler',
      query: { ara: 'acme' },
    });
  });
});

describe('CompanyRow', () => {
  it('"Sektör · Şehir"; biri yoksa yalnız öteki', () => {
    const company = { orgId: '1', name: 'Acme', slug: 'acme', city: 'İzmir', verified: true };
    const { rerender } = renderWithProviders(<CompanyRow company={company} sector="Enerji" />);
    expect(screen.getByText('Enerji · İzmir')).toBeTruthy();
    rerender(<CompanyRow company={company} />);
    expect(screen.getByText('İzmir')).toBeTruthy();
  });
});
