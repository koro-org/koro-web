// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ServiceWorkerRegistration } from './registration';

function stubServiceWorker() {
  const unregister = vi.fn(async () => true);
  const container = {
    register: vi.fn(async () => ({})),
    getRegistrations: vi.fn(async () => [{ unregister }, { unregister }]),
  };
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  return { container, unregister };
}

afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('ServiceWorkerRegistration', () => {
  it('üretimde /sw.js kökü kapsamla, HTTP önbelleğini atlayarak kaydedilir', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { container } = stubServiceWorker();
    render(<ServiceWorkerRegistration enabled />);
    await waitFor(() =>
      expect(container.register).toHaveBeenCalledWith('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      }),
    );
    expect(container.getRegistrations).not.toHaveBeenCalled();
  });

  it('kapatma anahtarı: kayıt yok, var olanlar silinir', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { container, unregister } = stubServiceWorker();
    render(<ServiceWorkerRegistration enabled={false} />);
    await waitFor(() => expect(unregister).toHaveBeenCalledTimes(2));
    expect(container.register).not.toHaveBeenCalled();
  });

  it('geliştirme/testte hiçbir şey yapmaz; desteklemeyen tarayıcıda hata yok', () => {
    const { container } = stubServiceWorker();
    render(<ServiceWorkerRegistration enabled />);
    expect(container.register).not.toHaveBeenCalled();

    vi.stubEnv('NODE_ENV', 'production');
    Reflect.deleteProperty(navigator, 'serviceWorker');
    expect(() => render(<ServiceWorkerRegistration enabled />)).not.toThrow();
  });

  it('bildirim izni istenmez', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const requestPermission = vi.fn();
    vi.stubGlobal('Notification', { requestPermission });
    stubServiceWorker();
    render(<ServiceWorkerRegistration enabled />);
    await new Promise((r) => setTimeout(r, 0));
    expect(requestPermission).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
