// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmEduVerificationMockHandler,
  getConfirmEmailMockHandler,
  getConfirmPasswordResetMockHandler,
  getConfirmPasswordResetSmsMockHandler,
  getRequestPasswordResetMockHandler,
  getResendEmailVerificationMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { EduVerification } from './edu-verification';
import { EmailVerification } from './email-verification';
import { PasswordReset } from './password-reset';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const TOKEN = 'Zm9vYmFyYmF6cXV4LWJhcl9iYXo';

function openLink(path: string, token?: string) {
  window.history.replaceState(null, '', token ? `${path}#token=${token}` : path);
}

afterEach(() => window.history.replaceState(null, '', '/'));

describe('EmailVerification (/dogrula)', () => {
  it('bağlantıyı açmak hiçbir şey göndermez; düğmeyle belirteç olduğu gibi gider, sonra adresten silinir', async () => {
    const calls = recorder();
    server.use(getConfirmEmailMockHandler((info) => calls.record(info)));
    openLink('/dogrula', TOKEN);
    renderWithProviders(<EmailVerification />);

    const button = await screen.findByRole('button', { name: 'E-postamı doğrula' });
    expect(calls.bodies).toEqual([]);
    await userEvent.setup().click(button);

    const done = await screen.findByRole('heading', { name: 'Hesabın açıldı.' });
    expect(document.activeElement).toBe(done);
    expect(calls.bodies).toEqual([{ token: TOKEN }]);
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/dogrula');
  });

  it('geçersiz belirteçte tek ekran ve yeni bağlantı isteme yolu', async () => {
    server.use(
      problem('post', '/api/v1/auth/email-verifications/confirm', {
        code: 'identity.invalid_token',
        status: 422,
      }),
      getResendEmailVerificationMockHandler({}),
    );
    openLink('/dogrula', TOKEN);
    renderWithProviders(<EmailVerification />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'E-postamı doğrula' }));
    const invalid = await screen.findByRole('heading', {
      name: 'Bu bağlantı geçersiz ya da süresi dolmuş.',
    });
    expect(document.activeElement).toBe(invalid);
    await user.click(screen.getByRole('button', { name: 'Yeni bağlantı iste' }));
    expect(
      screen.getByRole('heading', { name: 'Doğrulama e-postasını yeniden gönder' }),
    ).toBeTruthy();
  });

  it('belirteç yoksa yeniden gönderme; yanıt her durumda aynı (sızıntı yok)', async () => {
    const calls = recorder();
    server.use(
      getResendEmailVerificationMockHandler(async (info) => (await calls.record(info), {})),
    );
    openLink('/dogrula');
    renderWithProviders(<EmailVerification />);
    const user = userEvent.setup();
    const email = await screen.findByLabelText('E-posta');
    expect(email.getAttribute('autocomplete')).toBe('email');
    await user.type(email, 'biri@ornek.test');
    await user.click(screen.getByRole('button', { name: 'Yeniden gönder' }));
    expect(await screen.findByRole('heading', { name: 'E-postanı kontrol et.' })).toBeTruthy();
    expect(screen.getByText(/doğrulanmamış bir hesap varsa/)).toBeTruthy();
    expect(calls.bodies).toEqual([{ email: 'biri@ornek.test' }]);
  });
});

describe('PasswordReset (/sifre-sifirla)', () => {
  it('belirteç yoksa sıfırlama bağlantısı ister; sonuç adresten bağımsız', async () => {
    const calls = recorder();
    server.use(getRequestPasswordResetMockHandler(async (info) => (await calls.record(info), {})));
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-posta'), 'biri@ornek.test');
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));
    expect(await screen.findByText('Hesap varsa sıfırlama bağlantısını gönderdik.')).toBeTruthy();
    expect(calls.bodies).toEqual([{ email: 'biri@ornek.test', channel: 'email' }]);
  });

  it('SMS kanalı (WEB-063): tek tip metin, kod + yeni parola, adres yalnız bellekte', async () => {
    const requests = recorder();
    const confirms = recorder();
    server.use(
      getRequestPasswordResetMockHandler(async (info) => (await requests.record(info), {})),
      getConfirmPasswordResetSmsMockHandler((info) => confirms.record(info)),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-posta'), 'biri@ornek.test');
    await user.click(screen.getByLabelText('Kodu SMS ile gönder'));
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));

    const title = await screen.findByRole('heading', { name: 'Kodu gir' });
    expect(document.activeElement).toBe(title);
    // Hesap, numara, tercih var mı sızmaz: metin her durumda aynı (BE-186).
    expect(screen.getByRole('status').textContent).toBe(
      'Hesap varsa ve SMS ile sıfırlama açıksa 6 haneli bir kod gönderdik.',
    );
    expect(requests.bodies).toEqual([{ email: 'biri@ornek.test', channel: 'sms' }]);
    expect(screen.queryByLabelText('E-posta')).toBeNull();

    const code = screen.getByLabelText('SMS kodu');
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    const password = screen.getByLabelText('Yeni parola', { exact: true });
    expect(password.getAttribute('autocomplete')).toBe('new-password');
    expect(
      screen.getByRole('button', { name: 'Kodu yeniden gönder' }).getAttribute('aria-disabled'),
    ).toBe('true');
    await user.type(code, '123456');
    await user.type(password, 'yepyeni-uzun-bir-parola');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));

    expect(await screen.findByRole('heading', { name: 'Parolan değişti.' })).toBeTruthy();
    expect(confirms.bodies).toEqual([
      { email: 'biri@ornek.test', code: '123456', new_password: 'yepyeni-uzun-bir-parola' },
    ]);
    expect(window.location.href).not.toContain('biri');
    expect(window.location.href).not.toContain('123456');
  });

  it('yanıt beklenirken (BE-195: en az ~0,5 sn) yükleniyor durumu, ikinci gönderim yok (e-posta ve SMS)', async () => {
    // Go'nun gecikmesi kapıyla taklit edilir: kapı açılana dek yanıt yok (gerçek süreye bağlı değil).
    const gate = () => {
      let open = () => {};
      const opened = new Promise<void>((resolve) => (open = resolve));
      return { opened, open: () => open() };
    };
    const requestGate = gate();
    const confirmGate = gate();
    const requests = recorder();
    const confirms = recorder();
    server.use(
      getRequestPasswordResetMockHandler(async (info) => {
        await requests.record(info);
        await requestGate.opened;
        return {};
      }),
      getConfirmPasswordResetSmsMockHandler(async (info) => {
        await confirms.record(info);
        await confirmGate.opened;
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-posta'), 'biri@ornek.test');
    await user.click(screen.getByLabelText('Kodu SMS ile gönder'));
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));

    const busy = await screen.findByRole('button', { name: 'Gönderiliyor…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(busy.closest('form')?.getAttribute('aria-busy')).toBe('true');
    await user.click(busy);
    await user.type(screen.getByLabelText('E-posta'), '{Enter}');
    await waitFor(() => expect(requests.bodies).toHaveLength(1));
    requestGate.open();

    await user.type(await screen.findByLabelText('SMS kodu'), '123456');
    await user.type(
      screen.getByLabelText('Yeni parola', { exact: true }),
      'yepyeni-uzun-bir-parola',
    );
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    const confirming = await screen.findByRole('button', { name: 'Gönderiliyor…' });
    expect(confirming.getAttribute('aria-disabled')).toBe('true');
    await user.click(confirming);
    await waitFor(() => expect(confirms.bodies).toHaveLength(1));
    confirmGate.open();

    expect(await screen.findByRole('heading', { name: 'Parolan değişti.' })).toBeTruthy();
    expect(requests.bodies).toHaveLength(1);
    expect(confirms.bodies).toHaveLength(1);
  });

  it('SMS kodu yanlışsa (422) Go’nun iletisi; başka yöntem baştan', async () => {
    server.use(
      getRequestPasswordResetMockHandler({}),
      problem('post', '/api/v1/auth/password-resets/sms/confirm', {
        code: 'identity.invalid_sms_code',
        status: 422,
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-posta'), 'biri@ornek.test');
    await user.click(screen.getByLabelText('Kodu SMS ile gönder'));
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));
    await user.type(await screen.findByLabelText('SMS kodu'), '000000');
    await user.type(
      screen.getByLabelText('Yeni parola', { exact: true }),
      'yepyeni-uzun-bir-parola',
    );
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Kod geçersiz, kullanılmış ya da süresi dolmuş.',
    );
    await user.click(screen.getByRole('button', { name: 'Başka bir adres ya da yöntem dene' }));
    expect(screen.getByLabelText('E-posta')).toBeTruthy();
  });

  it('belirteçle yeni parola: gövde { token, new_password }, parola alanı new-password', async () => {
    const calls = recorder();
    server.use(getConfirmPasswordResetMockHandler((info) => calls.record(info)));
    openLink('/sifre-sifirla', TOKEN);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    const password = await screen.findByLabelText('Yeni parola', { exact: true });
    expect(password.getAttribute('type')).toBe('password');
    expect(password.getAttribute('autocomplete')).toBe('new-password');
    await user.type(password, 'yepyeni-uzun-bir-parola');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    expect(await screen.findByRole('heading', { name: 'Parolan değişti.' })).toBeTruthy();
    expect(calls.bodies).toEqual([{ token: TOKEN, new_password: 'yepyeni-uzun-bir-parola' }]);
    expect(window.location.hash).toBe('');
  });

  it('yaygın parola alana kendi iletisiyle yazılır', async () => {
    server.use(
      problem('post', '/api/v1/auth/password-resets/confirm', {
        code: 'identity.password_too_common',
        status: 422,
        errors: [{ location: 'body.new_password', message: 'is a common or breached password' }],
      }),
    );
    openLink('/sifre-sifirla', TOKEN);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText('Yeni parola', { exact: true }),
      'parola123parola123',
    );
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'parola123parola123');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    await waitFor(() =>
      expect(
        screen.getByLabelText('Yeni parola', { exact: true }).getAttribute('aria-invalid'),
      ).toBe('true'),
    );
    expect(document.body.textContent).toContain('Bu parola çok yaygın ya da kolay tahmin edilir');
    expect(document.body.textContent).not.toContain('is a common or breached password');
  });
});

describe('EduVerification (/dogrula/ogrenci)', () => {
  it('belirteci onaylar', async () => {
    const calls = recorder();
    server.use(getConfirmEduVerificationMockHandler((info) => calls.record(info)));
    openLink('/dogrula/ogrenci', TOKEN);
    renderWithProviders(<EduVerification />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Öğrenciliğimi doğrula' }));
    expect(await screen.findByRole('heading', { name: 'Öğrenciliğin doğrulandı.' })).toBeTruthy();
    expect(calls.bodies).toEqual([{ token: TOKEN }]);
  });

  it('adres başka hesabı doğruluyorsa Go’nun iletisi', async () => {
    server.use(
      problem('post', '/api/v1/auth/edu-verifications/confirm', {
        code: 'identity.edu_email_taken',
        status: 409,
      }),
    );
    openLink('/dogrula/ogrenci', TOKEN);
    renderWithProviders(<EduVerification />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Öğrenciliğimi doğrula' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Bu üniversite adresi başka bir hesabı doğruluyor.',
    );
  });

  it('hesapta doğum tarihi yoksa (409, BE-202): ileti + profile bağlantı, belirteç adreste kalır', async () => {
    server.use(
      problem('post', '/api/v1/auth/edu-verifications/confirm', {
        code: 'identity.birth_date_missing',
        status: 409,
      }),
    );
    openLink('/dogrula/ogrenci', TOKEN);
    renderWithProviders(<EduVerification />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Öğrenciliğimi doğrula' }));
    expect(await screen.findByRole('heading', { name: 'Önce doğum tarihini gir.' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Profiline git' }).getAttribute('href')).toBe(
      '/profil',
    );
    expect(window.location.hash).toBe(`#token=${TOKEN}`);
  });

  it('belirteç yoksa istek yok', async () => {
    openLink('/dogrula/ogrenci');
    renderWithProviders(<EduVerification />);
    expect(await screen.findByText(/doğrulama bağlantısıyla açılır/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('PasswordReset ek hâller (WEB-110)', () => {
  it('iki parola farklıysa istek gitmez, tekrar alanında ileti', async () => {
    const calls = recorder();
    server.use(getConfirmPasswordResetMockHandler((info) => calls.record(info)));
    openLink('/sifre-sifirla', TOKEN);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText('Yeni parola', { exact: true }),
      'yepyeni-uzun-bir-parola',
    );
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'baska-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('İki parola aynı olmalı.');
    expect(calls.bodies).toEqual([]);
  });

  it('geçersiz belirteç: "Bu bağlantı geçersiz ya da kullanılmış." ve yeni bağlantı isteği', async () => {
    server.use(
      problem('post', '/api/v1/auth/password-resets/confirm', {
        code: 'identity.invalid_token',
        status: 422,
      }),
    );
    openLink('/sifre-sifirla', TOKEN);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Yeni parola', { exact: true }), 'uzun-parola-1');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'uzun-parola-1');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    expect(
      await screen.findByRole('heading', { name: 'Bu bağlantı geçersiz ya da kullanılmış.' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yeni bağlantı iste' }));
    expect(screen.getByRole('heading', { name: 'Parolanı sıfırla' })).toBeTruthy();
    expect(window.location.hash).toBe('');
  });
});
