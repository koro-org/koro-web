// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { FilterNav } from './filter-nav';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

it('ikincil çip seçili durumu işaretler, değiştirirken ve temizlerken ana süzgeci korur', () => {
  const query = { durum: 'active', rol: 'member' };
  renderWithProviders(
    <>
      <FilterNav
        path="/uyeler"
        label="Durum"
        name="durum"
        current={query.durum}
        query={query}
        options={[{ value: 'active', label: 'Etkin' }]}
      />
      <FilterNav
        chips
        path="/uyeler"
        label="Rol"
        name="rol"
        current={query.rol}
        query={query}
        options={[
          { label: 'Tümü' },
          { value: 'member', label: 'Üye' },
          { value: 'admin', label: 'Yönetici' },
        ]}
      />
    </>,
  );
  const roles = within(screen.getByRole('navigation', { name: 'Rol' }));
  const current = roles.getByRole('link', { current: 'page' });
  expect(current.textContent).toBe('Üye');
  expect(current.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Etkin' }).querySelector('svg')).toBeNull();
  expect(roles.getByRole('link', { name: 'Yönetici' }).getAttribute('href')).toBe(
    '/uyeler?durum=active&rol=admin',
  );
  expect(roles.getByRole('link', { name: 'Tümü' }).getAttribute('href')).toBe(
    '/uyeler?durum=active',
  );
});
