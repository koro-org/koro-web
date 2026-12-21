// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getCompletePasswordResetSmsMockHandler,
  getConfirmEduVerificationMockHandler,
  getConfirmEmailMockHandler,
  getConfirmPasswordResetMockHandler,
  getRequestPasswordResetMockHandler,
  getResendEmailVerificationMockHandler,
  getVerifyPasswordResetSmsCodeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import tr from '@/messages/tr.json';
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

/** `verifyPasswordResetSmsCode` yanıtı (BE-240): tek kullanımlık sıfırlama belirteci + son geçerlilik. */
const GRANT = {
  reset_token: 'c21zLXJlc2V0LWdyYW50LXRva2VuLWZvci10ZXN0cw',
  expires_at: '2026-12-16T10:10:00Z',
};

type User = ReturnType<typeof userEvent.setup>;

/** İstek formu: adres + "SMS" → kod ekranı. */
async function requestSmsCode(user: User) {
  await user.type(await screen.findByLabelText('Hesabındaki e-posta adresi'), 'biri@ornek.test');
  await user.click(screen.getByLabelText('SMS'));
  await user.click(screen.getByRole('button', { name: 'SMS ile kod gönder' }));
}

/** Kod ekranı → yeni parola ekranı. */
async function verifyCode(user: User) {
  await user.type(await screen.findByLabelText('SMS kodu'), '123456');
  await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
  await screen.findByRole('heading', { name: 'Yeni parola belirle' });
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
    expect(screen.getByRole('status').textContent).toBe(
      'Giriş yapamazsan e-postana gelen bağlantıyla parolanı belirle.',
    );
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
    expect(screen.getByRole('link', { name: 'Giriş yap' }).getAttribute('href')).toBe('/giris');
    await user.type(email, 'biri@ornek.test');
    await user.click(screen.getByRole('button', { name: 'Yeniden gönder' }));
    expect(await screen.findByRole('heading', { name: 'E-postanı kontrol et.' })).toBeTruthy();
    expect(screen.getByText(/doğrulanmamış bir hesap varsa/)).toBeTruthy();
    expect(calls.bodies).toEqual([{ email: 'biri@ornek.test' }]);
  });

  it('yeniden gönderme 429 (BE-263): adres başına sınırın metni ve Retry-After süresi', async () => {
    server.use(
      problem(
        'post',
        '/api/v1/auth/email-verifications/resend',
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '90' } },
      ),
    );
    openLink('/dogrula');
    renderWithProviders(<EmailVerification />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-posta'), 'biri@ornek.test');
    await user.click(screen.getByRole('button', { name: 'Yeniden gönder' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'Bu adresle çok fazla deneme yapıldı, biraz sonra tekrar dene.',
      ),
    );
    expect(screen.getByRole('alert').textContent).toContain('1 dk 30 sn sonra tekrar dene.');
  });
});

describe('PasswordReset (/sifre-sifirla)', () => {
  it('belirteç yoksa sıfırlama bağlantısı ister; sonuç adresten bağımsız', async () => {
    const calls = recorder();
    server.use(getRequestPasswordResetMockHandler(async (info) => (await calls.record(info), {})));
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Hesabındaki e-posta adresi'), 'biri@ornek.test');
    await user.click(screen.getByRole('button', { name: 'E-postayla bağlantı gönder' }));
    expect(
      await screen.findByText('Bu adresle bir hesap varsa sıfırlama bağlantısını gönderdik.'),
    ).toBeTruthy();
    expect(calls.bodies).toEqual([{ email: 'biri@ornek.test', channel: 'email' }]);
  });

  it('yöntem değişince gönderim düğmesi ve açıklama eşleşir', async () => {
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'SMS' }));
    expect(screen.getByRole('button', { name: 'SMS ile kod gönder' })).toBeTruthy();
    expect(screen.getByText(/SMS ile sıfırlama açıksa telefonuna/)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'E-posta' }));
    expect(screen.getByRole('button', { name: 'E-postayla bağlantı gönder' })).toBeTruthy();
    expect(screen.getByText(/e-postandaki bağlantıyı aç/)).toBeTruthy();
  });

  it('SMS kanalı (WEB-063, WEB-127): tek tip metin, önce kod sonra yeni parola, belirteç yalnız bellekte', async () => {
    const requests = recorder();
    const verifies = recorder();
    const completes = recorder();
    server.use(
      getRequestPasswordResetMockHandler(async (info) => (await requests.record(info), {})),
      getVerifyPasswordResetSmsCodeMockHandler(
        async (info) => (await verifies.record(info), GRANT),
      ),
      getCompletePasswordResetSmsMockHandler((info) => completes.record(info)),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);

    const title = await screen.findByRole('heading', { name: 'Kodu gir' });
    expect(document.activeElement).toBe(title);
    // Hesap, numara, tercih var mı sızmaz: metin her durumda aynı (BE-186).
    expect(screen.getByRole('status').textContent).toBe(
      'Bu adresle bir hesap varsa ve SMS ile sıfırlama açıksa 6 haneli bir kod gönderdik.',
    );
    expect(requests.bodies).toEqual([{ email: 'biri@ornek.test', channel: 'sms' }]);
    expect(screen.queryByLabelText('Hesabındaki e-posta adresi')).toBeNull();
    // Kod adımında parola alanı yok (koro-design `kod`).
    expect(screen.queryByLabelText('Yeni parola', { exact: true })).toBeNull();

    const code = screen.getByLabelText('SMS kodu');
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    expect(
      screen.getByRole('button', { name: 'Kodu yeniden gönder' }).getAttribute('aria-disabled'),
    ).toBe('true');
    await user.type(code, '123456');
    await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));

    const newTitle = await screen.findByRole('heading', { name: 'Yeni parola belirle' });
    expect(document.activeElement).toBe(newTitle);
    expect(verifies.bodies).toEqual([{ email: 'biri@ornek.test', code: '123456' }]);
    expect(screen.queryByLabelText('SMS kodu')).toBeNull();
    const password = screen.getByLabelText('Yeni parola', { exact: true });
    expect(password.getAttribute('autocomplete')).toBe('new-password');
    // Belirteç DOM'a (gizli alan, öznitelik) girmez.
    expect(document.body.innerHTML).not.toContain(GRANT.reset_token);
    await user.type(password, 'yepyeni-uzun-bir-parola');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));

    expect(await screen.findByRole('heading', { name: 'Parolan değişti.' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Diğer cihazlardaki oturumların kapandı.');
    expect(completes.bodies).toEqual([
      { reset_token: GRANT.reset_token, new_password: 'yepyeni-uzun-bir-parola' },
    ]);
    // Adres, kod ve belirteç adreste, çerezde ve tarayıcı deposunda yok.
    for (const secret of ['biri', '123456', GRANT.reset_token]) {
      expect(window.location.href).not.toContain(secret);
      expect(document.cookie).not.toContain(secret);
    }
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('yanıt beklenirken (BE-195: en az ~0,5 sn) yükleniyor durumu, ikinci gönderim yok (istek ve kod)', async () => {
    // Go'nun gecikmesi kapıyla taklit edilir: kapı açılana dek yanıt yok (gerçek süreye bağlı değil).
    const gate = () => {
      let open = () => {};
      const opened = new Promise<void>((resolve) => (open = resolve));
      return { opened, open: () => open() };
    };
    const requestGate = gate();
    const verifyGate = gate();
    const requests = recorder();
    const verifies = recorder();
    server.use(
      getRequestPasswordResetMockHandler(async (info) => {
        await requests.record(info);
        await requestGate.opened;
        return {};
      }),
      getVerifyPasswordResetSmsCodeMockHandler(async (info) => {
        await verifies.record(info);
        await verifyGate.opened;
        return GRANT;
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);

    const busy = await screen.findByRole('button', { name: 'Gönderiliyor…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    expect(busy.closest('form')?.getAttribute('aria-busy')).toBe('true');
    await user.click(busy);
    await user.type(screen.getByLabelText('Hesabındaki e-posta adresi'), '{Enter}');
    await waitFor(() => expect(requests.bodies).toHaveLength(1));
    requestGate.open();

    await user.type(await screen.findByLabelText('SMS kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
    const verifying = await screen.findByRole('button', { name: 'Gönderiliyor…' });
    expect(verifying.getAttribute('aria-disabled')).toBe('true');
    await user.click(verifying);
    await user.type(screen.getByLabelText('SMS kodu'), '{Enter}');
    await waitFor(() => expect(verifies.bodies).toHaveLength(1));
    verifyGate.open();

    expect(await screen.findByRole('heading', { name: 'Yeni parola belirle' })).toBeTruthy();
    expect(requests.bodies).toHaveLength(1);
    expect(verifies.bodies).toHaveLength(1);
  });

  it('SMS kodu yanlışsa (422 identity.invalid_sms_code) kod alanında Go’nun iletisi; başka yöntem baştan', async () => {
    server.use(
      getRequestPasswordResetMockHandler({}),
      problem('post', '/api/v1/auth/password-resets/sms/verify', {
        code: 'identity.invalid_sms_code',
        status: 422,
        errors: [{ location: 'body.code', message: 'is wrong, used or expired' }],
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);
    await user.type(await screen.findByLabelText('SMS kodu'), '000000');
    await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));

    await waitFor(() =>
      expect(screen.getByLabelText('SMS kodu').getAttribute('aria-invalid')).toBe('true'),
    );
    expect(screen.getByText(tr.errors.identity.invalid_sms_code)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('SMS kodu'));
    expect(document.body.textContent).not.toContain('is wrong, used or expired');
    expect(screen.queryByRole('heading', { name: 'Yeni parola belirle' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Başka bir adres ya da yöntem dene' }));
    const title = screen.getByRole('heading', { name: 'Parolanı sıfırla' });
    expect(document.activeElement).toBe(title);
    expect((screen.getByLabelText('Hesabındaki e-posta adresi') as HTMLInputElement).value).toBe(
      'biri@ornek.test',
    );
  });

  it('kod adımında 429 + Retry-After: bekleme süresi, form kilitli (WEB-067)', async () => {
    let calls = 0;
    server.use(
      getRequestPasswordResetMockHandler({}),
      http.post('*/api/v1/auth/password-resets/sms/verify', () => {
        calls += 1;
        return HttpResponse.json(
          { type: 'urn:koro:problem:rate_limited', title: 'rate_limited', status: 429 },
          {
            status: 429,
            headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '45' },
          },
        );
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);
    await user.type(await screen.findByLabelText('SMS kodu'), '123456');
    const submit = screen.getByRole('button', { name: 'Kodu doğrula' });
    await user.click(submit);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('45 sn sonra tekrar dene.'),
    );
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    await user.click(submit);
    expect(calls).toBe(1);
  });

  it('parola kurala takılırsa aynı ekranda yeniden denenir; belirteç harcanmaz (aynı reset_token)', async () => {
    const completes = recorder();
    let refuse = true;
    server.use(
      getRequestPasswordResetMockHandler({}),
      getVerifyPasswordResetSmsCodeMockHandler(GRANT),
      http.post('*/api/v1/auth/password-resets/sms/complete', async (info) => {
        await completes.record(info);
        if (!refuse) return new HttpResponse(null, { status: 204 });
        refuse = false;
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:identity.password_too_common',
            title: 'identity.password_too_common',
            status: 422,
            code: 'identity.password_too_common',
            errors: [
              { location: 'body.new_password', message: 'is a common or breached password' },
            ],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);
    await verifyCode(user);

    await user.type(screen.getByLabelText('Yeni parola', { exact: true }), 'parola123parola123');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'parola123parola123');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    const password = screen.getByLabelText('Yeni parola', { exact: true });
    await waitFor(() => expect(password.getAttribute('aria-invalid')).toBe('true'));
    expect(document.body.textContent).toContain('Bu parola çok yaygın ya da tahmin edilmesi kolay');
    expect(screen.getByRole('heading', { name: 'Yeni parola belirle' })).toBeTruthy();

    await user.clear(password);
    await user.type(password, 'yepyeni-uzun-bir-parola');
    const repeat = screen.getByLabelText('Yeni parola, tekrar');
    await user.clear(repeat);
    await user.type(repeat, 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));
    expect(await screen.findByRole('heading', { name: 'Parolan değişti.' })).toBeTruthy();
    expect(completes.bodies).toEqual([
      { reset_token: GRANT.reset_token, new_password: 'parola123parola123' },
      { reset_token: GRANT.reset_token, new_password: 'yepyeni-uzun-bir-parola' },
    ]);
  });

  it('belirteç süresi dolmuş ya da kullanılmışsa (422 identity.invalid_token) "Bu kodun süresi doldu." ve başa dönüş', async () => {
    const requests = recorder();
    server.use(
      getRequestPasswordResetMockHandler(async (info) => (await requests.record(info), {})),
      getVerifyPasswordResetSmsCodeMockHandler(GRANT),
      problem('post', '/api/v1/auth/password-resets/sms/complete', {
        code: 'identity.invalid_token',
        status: 422,
        errors: [{ location: 'body.reset_token', message: 'is unknown, used or expired' }],
      }),
    );
    openLink('/sifre-sifirla');
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await requestSmsCode(user);
    await verifyCode(user);
    await user.type(screen.getByLabelText('Yeni parola', { exact: true }), 'uzun-parola-1');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'uzun-parola-1');
    await user.click(screen.getByRole('button', { name: 'Parolayı değiştir' }));

    const expired = await screen.findByRole('heading', { name: 'Bu kodun süresi doldu.' });
    expect(document.activeElement).toBe(expired);
    expect(screen.getByText('Yeni bir kod isteyebilirsin.')).toBeTruthy();
    expect(screen.queryByLabelText('Yeni parola', { exact: true })).toBeNull();

    // Başa dönüş: adres ve kanal yerinde, yeniden istemek tek tık (kod ekranı yeniden açılır).
    await user.click(screen.getByRole('button', { name: 'Yeni kod iste' }));
    const title = screen.getByRole('heading', { name: 'Parolanı sıfırla' });
    expect(document.activeElement).toBe(title);
    expect((screen.getByLabelText('Hesabındaki e-posta adresi') as HTMLInputElement).value).toBe(
      'biri@ornek.test',
    );
    expect((screen.getByLabelText('SMS') as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole('button', { name: 'SMS ile kod gönder' }));
    expect(await screen.findByRole('heading', { name: 'Kodu gir' })).toBeTruthy();
    expect(requests.bodies).toEqual([
      { email: 'biri@ornek.test', channel: 'sms' },
      { email: 'biri@ornek.test', channel: 'sms' },
    ]);
  });

  it('belirteçle yeni parola: kayda ve sıfırlamaya uyan metin (BE-268), gövde { token, new_password }', async () => {
    const calls = recorder();
    server.use(getConfirmPasswordResetMockHandler((info) => calls.record(info)));
    openLink('/sifre-sifirla', TOKEN);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    const password = await screen.findByLabelText('Yeni parola', { exact: true });
    expect(screen.getByRole('heading', { level: 1, name: 'Parolanı belirle' })).toBeTruthy();
    expect(password.getAttribute('type')).toBe('password');
    expect(password.getAttribute('autocomplete')).toBe('new-password');
    await user.type(password, 'yepyeni-uzun-bir-parola');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'yepyeni-uzun-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Parolayı kaydet' }));
    const done = await screen.findByRole('heading', { name: 'Parolan hazır.' });
    expect(document.activeElement).toBe(done);
    expect(screen.getByRole('link', { name: 'Giriş yap' }).getAttribute('href')).toBe('/giris');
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
    await user.click(screen.getByRole('button', { name: 'Parolayı kaydet' }));
    await waitFor(() =>
      expect(
        screen.getByLabelText('Yeni parola', { exact: true }).getAttribute('aria-invalid'),
      ).toBe('true'),
    );
    expect(document.body.textContent).toContain('Bu parola çok yaygın ya da tahmin edilmesi kolay');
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
      'Bu üniversite e-postası başka bir hesapta kullanılıyor.',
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
    expect(await screen.findByRole('heading', { name: 'Doğrulama bağlantısı eksik' })).toBeTruthy();
    expect(screen.getByText(/Yeniden başlatmak için giriş yapman gerekir/)).toBeTruthy();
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
    await user.click(screen.getByRole('button', { name: 'Parolayı kaydet' }));
    expect(await screen.findByText('İki parola aynı olmalı.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Yeni parola, tekrar'));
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
    await user.click(screen.getByRole('button', { name: 'Parolayı kaydet' }));
    expect(
      await screen.findByRole('heading', { name: 'Bu bağlantı geçersiz ya da kullanılmış.' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Yeni bağlantı iste' }));
    expect(screen.getByRole('heading', { name: 'Parolanı sıfırla' })).toBeTruthy();
    expect(window.location.hash).toBe('');
  });
});
