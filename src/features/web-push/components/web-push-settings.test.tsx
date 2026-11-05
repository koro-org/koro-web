// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDeleteMyWebPushSubscriptionMockHandler,
  getRegisterMyWebPushSubscriptionMockHandler,
} from '@/lib/api/generated/endpoints/notify/notify.msw';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { installWebPushBrowser, uninstallWebPushBrowser, VAPID_KEY } from '@/test/web-push';

import { ownerTag, readWebPushRecord, writeWebPushRecord } from '../store';
import { WebPushSettings } from './web-push-settings';

const USER = '0190a000-0000-7000-8000-0000000000a1';
const SUB_ID = '0190a000-0000-7000-8000-0000000000b1';
const config = { enabled: true, vapid_public_key: VAPID_KEY };

function renderSettings(serviceWorker = true) {
  return renderWithProviders(
    <WebPushSettings config={config} userId={USER} serviceWorker={serviceWorker} />,
  );
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  window.localStorage.clear();
});
afterEach(() => {
  uninstallWebPushBrowser();
  vi.unstubAllEnvs();
  window.localStorage.clear();
});

describe('WebPushSettings', () => {
  it('açılışta izin istenmez; izin yalnız düğmeyle, kabulde abone olunur', async () => {
    const browser = installWebPushBrowser();
    server.use(getRegisterMyWebPushSubscriptionMockHandler({ web_push_subscription_id: SUB_ID }));
    renderSettings();
    expect(await screen.findByText('Bu tarayıcıda bildirimler kapalı.')).toBeTruthy();
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' }));
    expect(await screen.findByText('Bu tarayıcıda bildirimler açık.')).toBeTruthy();
    expect(browser.log).toEqual(['requestPermission', 'subscribe']);
    expect(readWebPushRecord()?.id).toBe(SUB_ID);
    expect(screen.getByRole('button', { name: 'Bu tarayıcıda bildirimleri kapat' })).toBeTruthy();
  });

  it('izin reddedilirse tarayıcı ayarı yönergesi; düğme yok', async () => {
    installWebPushBrowser({ answer: 'denied' });
    renderSettings();
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' }));
    expect(await screen.findByText(/site ayarlarından bildirim iznini/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('istem kapatılırsa bilgi; yeniden denenebilir', async () => {
    installWebPushBrowser({ answer: 'default' });
    renderSettings();
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' }));
    expect((await screen.findByText(/Bildirim izni verilmedi/)).textContent).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' })).toBeTruthy();
  });

  it('Go hatası çevrili ileti olarak görünür', async () => {
    installWebPushBrowser({ permission: 'granted' });
    server.use(
      problem('post', '/api/v1/me/web-push-subscriptions', {
        code: 'notify.web_push_unavailable',
        status: 503,
      }),
    );
    renderSettings();
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Tarayıcı bildirimleri şu anda kapalı.',
    );
  });

  it('açıkken kapat: Go’daki kayıt silinir, abonelik kapanır', async () => {
    const browser = installWebPushBrowser({ permission: 'granted' });
    server.use(
      getRegisterMyWebPushSubscriptionMockHandler({ web_push_subscription_id: SUB_ID }),
      getDeleteMyWebPushSubscriptionMockHandler(() => void browser.log.push('DELETE')),
    );
    // Önce aç (izin verilmiş), sonra kapat.
    renderSettings();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Bu tarayıcıda bildirimleri aç' }));
    await user.click(
      await screen.findByRole('button', { name: 'Bu tarayıcıda bildirimleri kapat' }),
    );
    await waitFor(() => expect(readWebPushRecord()).toBeUndefined());
    expect(browser.log).toEqual(['subscribe', 'DELETE', 'unsubscribe']);
    expect(await screen.findByText('Bu tarayıcıda bildirimler kapalı.')).toBeTruthy();
  });

  it('service worker kapalıysa (geliştirme derlemesi ya da anahtar) kullanılamaz notu, düğme yok', async () => {
    installWebPushBrowser();
    writeWebPushRecord({ id: SUB_ID, owner: await ownerTag(USER) });
    renderSettings(false);
    expect(await screen.findByText(/Bu tarayıcıda bildirimler kullanılamıyor/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
