// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCompleteMfaLoginMockHandler,
  getCreateSessionMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { LoginForm } from './login-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const CHALLENGE = '6f1c2a4e-1b7d-4c2a-9e3f-0a1b2c3d4e5f';
const session = { user_id: '0190a000-0000-7000-8000-0000000000aa', mfa_required: false };

async function fillAndSubmit(email = 'deniz@ornek.test', password = 'dogru-parola') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-posta adresi'), email);
  await user.type(screen.getByLabelText('Parola'), password);
  await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
  return user;
}

beforeEach(() => navigationMock.router.replace.mockReset());

describe('LoginForm', () => {
  it('erişilebilir alanlar: etiket, otomatik doldurma, zorunlu', () => {
    renderWithProviders(<LoginForm next="/panel" />);
    const email = screen.getByLabelText('E-posta adresi');
    expect(email.getAttribute('type')).toBe('email');
    expect(email.getAttribute('autocomplete')).toBe('username');
    expect(email.hasAttribute('required')).toBe(true);
    expect(screen.getByLabelText('Parola').getAttribute('autocomplete')).toBe('current-password');
    expect(screen.getByRole('button', { name: 'Giriş yap' }).closest('form')?.noValidate).toBe(
      true,
    );
  });

  it('boş gönderimde istek atmaz; hata özeti odak alır, alanlar aria-invalid + aria-describedby', async () => {
    const calls = recorder();
    server.use(getCreateSessionMockHandler(async (info) => (await calls.record(info), session)));
    renderWithProviders(<LoginForm next="/panel" />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Giriş yap' }));

    const summary = await screen.findByRole('alert');
    expect(document.activeElement).toBe(summary);
    expect(summary.textContent).toContain('E-posta adresi: Bu alanı doldurun.');
    const email = screen.getByLabelText('E-posta adresi');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    const describedBy = email.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)?.textContent).toBe('Bu alanı doldurun.');
    // özetteki bağlantı alana götürür
    const link = screen.getByRole('link', { name: /E-posta adresi/ });
    expect(link.getAttribute('href')).toBe(`#${email.id}`);
    await userEvent.setup().click(link);
    expect(document.activeElement).toBe(email);
    expect(calls.bodies).toEqual([]);
  });

  it('yanlış bilgi: Go’nun tek iletisi form düzeyinde, alan işaretlenmez (hesap var/yok ipucu yok)', async () => {
    server.use(
      problem('post', '/api/v1/auth/sessions', {
        code: 'identity.invalid_credentials',
        status: 401,
      }),
    );
    renderWithProviders(<LoginForm next="/panel" />);
    await fillAndSubmit();
    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain('E-posta adresi ya da parola hatalı.');
    expect(screen.getByLabelText('E-posta adresi').hasAttribute('aria-invalid')).toBe(false);
    expect(screen.getByLabelText('Parola').hasAttribute('aria-invalid')).toBe(false);
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
  });

  it('başarıda yalnız güvenli `next` yoluna gider', async () => {
    const calls = recorder();
    server.use(getCreateSessionMockHandler(async (info) => (await calls.record(info), session)));
    renderWithProviders(<LoginForm next="/kulup/ayarlar?sekme=1" />);
    await fillAndSubmit();
    await waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith('/kulup/ayarlar?sekme=1'),
    );
    expect(calls.bodies).toEqual([{ email: 'deniz@ornek.test', password: 'dogru-parola' }]);
  });

  it('dışarıyı gösteren `next` varsayılana düşer', async () => {
    server.use(getCreateSessionMockHandler(session));
    renderWithProviders(<LoginForm next="//evil.example" />);
    await fillAndSubmit();
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/panel'));
  });

  it('çift gönderim: istek sürerken ikinci gönderim yok sayılır', async () => {
    let count = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post('*/api/v1/auth/sessions', async () => {
        count += 1;
        await gate;
        return HttpResponse.json(session);
      }),
    );
    renderWithProviders(<LoginForm next="/panel" />);
    const user = await fillAndSubmit();
    const button = screen.getByRole('button', { name: 'Gönderiliyor…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    await user.keyboard('{Enter}');
    release();
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledTimes(1));
    expect(count).toBe(1);
  });

  describe('MFA', () => {
    const mfaSession = {
      mfa_required: true,
      challenge_id: CHALLENGE,
      expires_at: '2026-10-25T10:05:00Z',
    };

    it('parola adımı challenge döndürürse kod adımına geçer; challenge Go’nun verdiği gibi gider', async () => {
      const calls = recorder();
      server.use(
        getCreateSessionMockHandler(mfaSession),
        getCompleteMfaLoginMockHandler(async (info) => (await calls.record(info), session)),
      );
      renderWithProviders(<LoginForm next="/profil" />);
      const user = await fillAndSubmit();

      const heading = await screen.findByRole('heading', { name: 'İki adımlı doğrulama' });
      expect(document.activeElement).toBe(heading);
      expect(navigationMock.router.replace).not.toHaveBeenCalled();
      const code = screen.getByLabelText('Doğrulama kodu');
      expect(code.getAttribute('autocomplete')).toBe('one-time-code');
      expect(code.getAttribute('inputmode')).toBe('numeric');

      await user.type(code, '123456');
      await user.click(screen.getByRole('button', { name: 'Doğrula ve giriş yap' }));
      await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/profil'));
      expect(calls.bodies).toEqual([{ challenge_id: CHALLENGE, totp_code: '123456' }]);
    });

    it('kurtarma kodu yalnız recovery_code olarak gider', async () => {
      const calls = recorder();
      server.use(
        getCreateSessionMockHandler(mfaSession),
        getCompleteMfaLoginMockHandler(async (info) => (await calls.record(info), session)),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.click(await screen.findByRole('button', { name: 'Kurtarma kodu kullan' }));
      await user.type(screen.getByLabelText('Kurtarma kodu'), 'abcd-efgh');
      await user.click(screen.getByRole('button', { name: 'Doğrula ve giriş yap' }));
      await waitFor(() => expect(calls.bodies).toHaveLength(1));
      expect(calls.bodies[0]).toEqual({ challenge_id: CHALLENGE, recovery_code: 'abcd-efgh' });
    });

    it('yanlış kodda Go’nun iletisi gösterilir, baştan başlanabilir', async () => {
      server.use(
        getCreateSessionMockHandler(mfaSession),
        problem('post', '/api/v1/auth/sessions/mfa', {
          code: 'identity.mfa_login_failed',
          status: 401,
        }),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.type(await screen.findByLabelText('Doğrulama kodu'), '000000');
      await user.click(screen.getByRole('button', { name: 'Doğrula ve giriş yap' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Kod doğrulanamadı.');
      await user.click(screen.getByRole('button', { name: 'Baştan giriş yap' }));
      expect(screen.getByLabelText('Parola')).toBeTruthy();
      expect(navigationMock.router.replace).not.toHaveBeenCalled();
    });
  });
});
