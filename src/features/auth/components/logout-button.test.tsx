// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { decodeVapidKey } from '@/features/web-push/key';
import { ownerTag, readWebPushRecord, writeWebPushRecord } from '@/features/web-push/store';
import { getDeleteCurrentSessionMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { getDeleteMyWebPushSubscriptionMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
import { hardNavigate } from '@/lib/hard-navigate';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { installWebPushBrowser, uninstallWebPushBrowser, VAPID_KEY } from '@/test/web-push';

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

  it('çıkışta sekme deposundaki şirket sepetleri silinir (WEB-028)', async () => {
    server.use(getDeleteCurrentSessionMockHandler());
    window.sessionStorage.setItem('koro.cart.v1.0190a000-0000-7000-8000-00000000c001', '{}');
    window.sessionStorage.setItem('baska.anahtar', 'kalir');
    renderWithProviders(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalled());
    expect(
      window.sessionStorage.getItem('koro.cart.v1.0190a000-0000-7000-8000-00000000c001'),
    ).toBeNull();
    expect(window.sessionStorage.getItem('baska.anahtar')).toBe('kalir');
    window.sessionStorage.clear();
  });

  it('web push: oturum kapanmadan önce Go’daki kayıt silinir, abonelik tarayıcıda kapanır (WEB-058)', async () => {
    const browser = installWebPushBrowser({
      permission: 'granted',
      subscribedWith: decodeVapidKey(VAPID_KEY),
    });
    const id = '0190a000-0000-7000-8000-0000000000b1';
    writeWebPushRecord({ id, owner: await ownerTag('0190a000-0000-7000-8000-0000000000a1') });
    server.use(
      getDeleteMyWebPushSubscriptionMockHandler(() => void browser.log.push('DELETE push')),
      getDeleteCurrentSessionMockHandler(() => void browser.log.push('DELETE session')),
    );
    renderWithProviders(<LogoutButton />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalled());
    expect(browser.log).toEqual(['DELETE push', 'unsubscribe', 'DELETE session']);
    expect(readWebPushRecord()).toBeUndefined();
    uninstallWebPushBrowser();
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
