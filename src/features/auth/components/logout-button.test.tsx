// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getDeleteCurrentSessionMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { hardNavigate } from '@/lib/hard-navigate';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { LogoutButton } from './logout-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeEach(() => vi.mocked(hardNavigate).mockReset());

describe('LogoutButton', () => {
  it('oturumu Go’da kapatır ve giriş sayfasına tam sayfa geçer (dil korunur)', async () => {
    let calls = 0;
    server.use(getDeleteCurrentSessionMockHandler(() => void (calls += 1)));
    renderWithProviders(<LogoutButton />, { locale: 'en' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/en/giris'));
    expect(calls).toBe(1);
  });

  it('oturum zaten kapalıysa (401) sonuç aynı', async () => {
    server.use(
      problem('delete', '/api/v1/auth/sessions/current', { code: 'unauthenticated', status: 401 }),
    );
    renderWithProviders(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/giris'));
  });

  it('başka hatada sayfada kalır ve iletiyi gösterir', async () => {
    server.use(
      problem('delete', '/api/v1/auth/sessions/current', { code: 'unavailable', status: 503 }),
    );
    renderWithProviders(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Hizmet şu anda kullanılamıyor. Biraz sonra tekrar deneyin.',
    );
    expect(hardNavigate).not.toHaveBeenCalled();
  });
});
