// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScreenOutlet } from '@/components/shell/screen-outlet';
import { toast } from '@/components/ui/toast';

import { decodeVapidKey } from '@/features/web-push/key';
import { ownerTag, readWebPushRecord, writeWebPushRecord } from '@/features/web-push/store';
import { getDeleteCurrentSessionMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { getDeleteMyWebPushSubscriptionMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
import { hardNavigate } from '@/lib/hard-navigate';
import { holdHistoryDuringTakeover, takeOverScreen } from '@/lib/screen-takeover';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { installWebPushBrowser, uninstallWebPushBrowser, VAPID_KEY } from '@/test/web-push';

import { unfinishedLogout } from '../logout';
import { LogoutButton, LogoutLink } from './logout-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const SESSION = '/api/v1/auth/sessions/current';
const T = tr.auth.session.incomplete;

beforeEach(() => vi.mocked(hardNavigate).mockReset());
afterEach(() => {
  act(() => takeOverScreen(undefined));
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('çıkış', () => {
  it('oturumu Go’da kapatır ve giriş sayfasına tam sayfa geçer (dil korunur)', async () => {
    let calls = 0;
    server.use(getDeleteCurrentSessionMockHandler(() => void (calls += 1)));
    renderWithProviders(<LogoutLink />, { locale: 'en' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/en/giris'));
    expect(calls).toBe(1);
  });

  it('çıkışta sekme deposundaki şirket sepetleri silinir (WEB-028)', async () => {
    server.use(getDeleteCurrentSessionMockHandler());
    window.sessionStorage.setItem('koro.cart.v1.0190a000-0000-7000-8000-00000000c001', '{}');
    window.sessionStorage.setItem('baska.anahtar', 'kalir');
    renderWithProviders(<LogoutLink />);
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
    renderWithProviders(<LogoutLink />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalled());
    expect(browser.log).toEqual(['DELETE push', 'unsubscribe', 'DELETE session']);
    expect(readWebPushRecord()).toBeUndefined();
    uninstallWebPushBrowser();
  });

  it('oturum zaten kapalıysa (401) sonuç aynı', async () => {
    server.use(problem('delete', SESSION, { code: 'unauthenticated', status: 401 }));
    renderWithProviders(<LogoutLink />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/giris'));
  });
});

describe('oturum kapatılamadı (WEB-223)', () => {
  const page = (
    <ScreenOutlet>
      <p>Ada Yılmaz</p>
      <LogoutLink />
    </ScreenOutlet>
  );
  const logout = () =>
    userEvent.setup().click(screen.getByRole('button', { name: tr.auth.session.logout }));
  const title = () => screen.findByRole('heading', { level: 1, name: T.title });

  it.each([
    ['ağ hatası', http.delete(`*${SESSION}`, () => HttpResponse.error()), T.network],
    ['503', problem('delete', SESSION, { code: 'unavailable', status: 503 }), T.server],
    ['429', problem('delete', SESSION, { code: 'rate_limited', status: 429 }), T.server],
  ])('%s: veri silinir, sayfa ekrandan kalkar, durum söylenir', async (_name, handler, text) => {
    server.use(handler);
    window.sessionStorage.setItem('koro.cart.v1.0190a000-0000-7000-8000-00000000c001', '{}');
    document.title = 'Ada Yılmaz · Koro';
    const dismiss = vi.spyOn(toast, 'dismiss');
    const { client } = renderWithProviders(page);
    client.setQueryData(['me'], { name: 'Ada Yılmaz' });
    await logout();

    expect(document.activeElement).toBe(await title());
    expect(screen.getByRole('alert').textContent).toBe(text);
    expect(screen.queryByText('Ada Yılmaz')).toBeNull();
    expect(document.title).toBe(T.title);
    expect(dismiss).toHaveBeenCalled();
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(Object.keys(window.sessionStorage)).toEqual(['koro.logout.unfinished']);
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('bağlantı yokken istek beklemeye alınmaz, durum hemen söylenir', async () => {
    window.dispatchEvent(new Event('offline'));
    try {
      server.use(http.delete(`*${SESSION}`, () => HttpResponse.error()));
      renderWithProviders(page);
      await logout();
      expect(await title()).toBeTruthy();
    } finally {
      window.dispatchEvent(new Event('online'));
    }
  });

  it('yeniden deneme: yine olmazsa söyler ve metni nedene göre değişir; olunca girişe geçer', async () => {
    server.use(http.delete(`*${SESSION}`, () => HttpResponse.error()));
    renderWithProviders(page);
    await logout();
    await title();
    const user = userEvent.setup();
    const retry = screen.getByRole('button', { name: T.retry });

    server.use(problem('delete', SESSION, { code: 'unavailable', status: 503 }));
    await user.click(retry);
    expect(await screen.findByText(T.stillOpen)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(T.stillOpen);
    expect(screen.getByRole('alert').textContent).toBe(T.server);
    expect(unfinishedLogout()).toBe('server');
    expect(hardNavigate).not.toHaveBeenCalled();

    let calls = 0;
    server.use(getDeleteCurrentSessionMockHandler(() => void (calls += 1)));
    await user.dblClick(retry);
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/giris'));
    expect(calls).toBe(1);
    expect(unfinishedLogout()).toBeUndefined();
  });

  it('geri tuşu yönlendiriciye ulaşmaz', async () => {
    const router = vi.fn();
    holdHistoryDuringTakeover(); // tarayıcıda `instrumentation-client.ts`, Next'ten önce
    window.addEventListener('popstate', router);
    server.use(http.delete(`*${SESSION}`, () => HttpResponse.error()));
    renderWithProviders(page);
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(router).toHaveBeenCalledTimes(1);
    await logout();
    await title();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(router).toHaveBeenCalledTimes(1);
    window.removeEventListener('popstate', router);
  });

  it('geri tuşuyla dönülen sayfada da çıkış ekranı; yenilenen sayfada oturum açık görünür', async () => {
    const opened = (type: string) =>
      vi
        .spyOn(performance, 'getEntriesByType')
        .mockReturnValue([{ type } as unknown as PerformanceEntry]);
    window.sessionStorage.setItem('koro.logout.unfinished', 'server');
    opened('back_forward');
    const back = renderWithProviders(page);
    expect(await title()).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(T.server);
    back.unmount();
    act(() => takeOverScreen(undefined));

    opened('reload');
    renderWithProviders(page);
    expect(screen.getByText('Ada Yılmaz')).toBeTruthy();
    expect(unfinishedLogout()).toBeUndefined();

    // Tarayıcının bellekten açtığı sayfa (bfcache) yeniden yüklenmez, `pageshow` alır.
    window.sessionStorage.setItem('koro.logout.unfinished', 'network');
    act(() => {
      const event = new Event('pageshow');
      Object.defineProperty(event, 'persisted', { value: true });
      window.dispatchEvent(event);
    });
    expect(await title()).toBeTruthy();
    expect(screen.queryByText('Ada Yılmaz')).toBeNull();
  });

  it('yerinde çıkış (davet): sayfa kalır, ileti düğmenin altında, aynı düğme yeniden dener', async () => {
    const onLoggedOut = vi.fn();
    server.use(http.delete(`*${SESSION}`, () => HttpResponse.error()));
    renderWithProviders(
      <ScreenOutlet>
        <LogoutButton onLoggedOut={onLoggedOut} />
      </ScreenOutlet>,
    );
    await logout();
    expect((await screen.findByRole('alert')).textContent).toBe(T.network);
    expect(onLoggedOut).not.toHaveBeenCalled();

    server.use(getDeleteCurrentSessionMockHandler());
    await logout();
    await waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(hardNavigate).not.toHaveBeenCalled();
  });
});
