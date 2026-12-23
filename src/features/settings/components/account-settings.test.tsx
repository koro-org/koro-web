// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getChangeMyPasswordMockHandler,
  getConfirmEmailChangeMockHandler,
  getRequestEmailChangeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { EmailChangeConfirm } from './email-change-confirm';
import { EmailChangeForm } from './email-change-form';
import { PasswordChangeForm } from './password-change-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeEach(() => navigationMock.router.refresh.mockReset());

describe('EmailChangeForm', () => {
  it('MFA’sız hesap: yeni adres + parola kanıtı; sonuç metni tek', async () => {
    const calls = recorder();
    server.use(getRequestEmailChangeMockHandler(async (info) => (await calls.record(info), {})));
    renderWithProviders(
      <EmailChangeForm
        currentEmail="deniz@ornek.example"
        mfaEnabled={false}
        smsMfaEnabled={false}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('Şu anki adresin: deniz@ornek.example')).toBeTruthy();
    expect(screen.queryByLabelText('Doğrulama kodu')).toBeNull();
    await user.type(screen.getByLabelText('Yeni e-posta adresi'), 'yeni@ornek.example');
    await user.type(screen.getByLabelText('Mevcut parolan'), 'parola-parola-parola');
    await user.click(screen.getByRole('button', { name: 'Yeni adrese onay bağlantısı gönder' }));
    const done = await screen.findByRole('heading', { name: 'Yeni adresini kontrol et' });
    expect(document.activeElement).toBe(done);
    expect(calls.bodies).toEqual([
      { new_email: 'yeni@ornek.example', reauth: { password: 'parola-parola-parola' } },
    ]);
  });

  it('MFA’lı hesap: TOTP kanıtı; yanlış kanıtta Go’nun iletisi', async () => {
    const calls = recorder();
    server.use(
      problem('post', '/api/v1/me/email-change', { code: 'identity.reauth_failed', status: 403 }),
    );
    renderWithProviders(
      <EmailChangeForm currentEmail="d@o.example" mfaEnabled smsMfaEnabled={false} />,
    );
    const user = userEvent.setup();
    expect(screen.queryByLabelText('Mevcut parolan')).toBeNull();
    await user.type(screen.getByLabelText('Yeni e-posta adresi'), 'yeni@ornek.example');
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Yeni adrese onay bağlantısı gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Parola ya da doğrulama kodu hatalı',
    );
    expect(calls.bodies).toEqual([]);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('kanıt eksik dendiğinde (reauth_required) sayfa verisi yenilenir', async () => {
    server.use(
      problem('post', '/api/v1/me/email-change', { code: 'identity.reauth_required', status: 403 }),
    );
    renderWithProviders(
      <EmailChangeForm currentEmail="d@o.example" mfaEnabled={false} smsMfaEnabled={false} />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Yeni e-posta adresi'), 'yeni@ornek.example');
    await user.type(screen.getByLabelText('Mevcut parolan'), 'x');
    await user.click(screen.getByRole('button', { name: 'Yeni adrese onay bağlantısı gönder' }));
    await screen.findByRole('alert');
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('kanıt boşsa istek gitmez', async () => {
    let calls = 0;
    server.use(getRequestEmailChangeMockHandler(() => (calls++, {})));
    renderWithProviders(
      <EmailChangeForm currentEmail="d@o.example" mfaEnabled={false} smsMfaEnabled={false} />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Yeni e-posta adresi'), 'yeni@ornek.example');
    await user.click(screen.getByRole('button', { name: 'Yeni adrese onay bağlantısı gönder' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Mevcut parolan');
    expect(calls).toBe(0);
  });
});

describe('PasswordChangeForm', () => {
  it('MFA’sız: mevcut + yeni parola, reauth gönderilmez', async () => {
    const calls = recorder();
    server.use(getChangeMyPasswordMockHandler((info) => calls.record(info)));
    renderWithProviders(<PasswordChangeForm mfaEnabled={false} smsMfaEnabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parola'), 'eski-parola-eski-parola');
    await user.type(screen.getByLabelText('Yeni parola'), 'yeni-parola-yeni-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    await screen.findByRole('heading', { name: 'Parolan değişti' });
    expect(calls.bodies).toEqual([
      { current_password: 'eski-parola-eski-parola', new_password: 'yeni-parola-yeni-parola' },
    ]);
  });

  it('MFA’lı: ek olarak reauth.totp_code; zayıf parolada Go’nun iletisi', async () => {
    const calls = recorder();
    server.use(getChangeMyPasswordMockHandler((info) => calls.record(info)));
    renderWithProviders(<PasswordChangeForm mfaEnabled smsMfaEnabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parola'), 'eski-parola-eski-parola');
    await user.type(screen.getByLabelText('Yeni parola'), 'yeni-parola-yeni-parola');
    await user.type(screen.getByLabelText('Doğrulama kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    await screen.findByRole('heading', { name: 'Parolan değişti' });
    expect(calls.bodies).toEqual([
      {
        current_password: 'eski-parola-eski-parola',
        new_password: 'yeni-parola-yeni-parola',
        reauth: { totp_code: '123456' },
      },
    ]);
  });

  it('Go zayıf parola derse alan iletisi', async () => {
    server.use(
      problem('post', '/api/v1/me/password', {
        code: 'identity.weak_password',
        status: 422,
        errors: [{ location: 'body.new_password', message: 'weak' }],
      }),
    );
    renderWithProviders(<PasswordChangeForm mfaEnabled={false} smsMfaEnabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parola'), 'eski-parola-eski-parola');
    await user.type(screen.getByLabelText('Yeni parola'), 'parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Yeni parola').getAttribute('aria-invalid')).toBe('true'),
    );
  });

  it('Go kişisel bilgi içeren parola derse alan iletisi', async () => {
    server.use(
      problem('post', '/api/v1/me/password', {
        code: 'identity.password_contains_personal_info',
        status: 422,
        errors: [
          {
            location: 'body.new_password',
            message: 'must not contain your e-mail address or name',
          },
        ],
      }),
    );
    renderWithProviders(<PasswordChangeForm mfaEnabled={false} smsMfaEnabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parola'), 'eski-parola-eski-parola');
    await user.type(screen.getByLabelText('Yeni parola'), 'ayse-kaya-1990');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Yeni parola').getAttribute('aria-invalid')).toBe('true'),
    );
    expect(document.body.textContent).toContain('Parola e-posta adresini ya da adını içermemeli');
  });
});

describe('EmailChangeConfirm (/dogrula/eposta-degisikligi)', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('belirteç yalnız düğmeyle gider, sonra adres çubuğundan silinir', async () => {
    const calls = recorder();
    server.use(getConfirmEmailChangeMockHandler((info) => calls.record(info)));
    window.history.replaceState(null, '', '/dogrula/eposta-degisikligi#token=abcDEF123_-');
    renderWithProviders(<EmailChangeConfirm />);
    const button = await screen.findByRole('button', { name: 'Yeni adresimi doğrula' });
    expect(calls.bodies).toEqual([]);
    await userEvent.setup().click(button);
    await screen.findByRole('heading', { name: 'E-posta adresin değişti.' });
    expect(calls.bodies).toEqual([{ token: 'abcDEF123_-' }]);
    expect(window.location.hash).toBe('');
  });

  it('belirteçsiz açılırsa yalnız açıklama', async () => {
    window.history.replaceState(null, '', '/dogrula/eposta-degisikligi');
    renderWithProviders(<EmailChangeConfirm />);
    expect(await screen.findByRole('heading', { name: 'Onay bağlantısı eksik' })).toBeTruthy();
    expect(screen.getByText(/Hesap ayarlarına erişmek için giriş yapman gerekir/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
