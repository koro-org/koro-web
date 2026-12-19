// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ADMIN_PATHS } from '@/lib/routes';
import { renderWithProviders } from '@/test/render';

import { Eye } from './eyes';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

it('dört göz adımında diğer kullanıcı doğrudan hesap bağlantısıdır', () => {
  renderWithProviders(
    <dl>
      <Eye label="Başlatan" by="user1" me="user2" />
      <Eye label="Onaylayan" by="user2" me="user2" />
    </dl>,
  );
  const actor = screen.getByRole('link', { name: 'başka bir kullanıcı' });
  expect(actor.getAttribute('href')).toBe(ADMIN_PATHS.user('user1'));
  expect(actor.parentElement?.tagName).toBe('DD');
  expect(screen.getByText('sen').closest('a')).toBeNull();
});
