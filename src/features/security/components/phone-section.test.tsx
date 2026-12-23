// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RESEND_SECONDS } from '@/features/sms/resend';
import {
  getConfirmPhoneVerificationMockHandler,
  getDisableSmsMfaMockHandler,
  getEnableSmsMfaMockHandler,
  getRemoveMyPhoneMockHandler,
  getStartPhoneVerificationMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { PhoneSection } from './phone-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const NUMBER = '0544 987 65 21';
const HINT = '***21';
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const PHONE = {
  number_hint: HINT,
  verified_at: '2026-10-20T10:00:00Z',
  sms_mfa_enabled: false,
  sms_reset_allowed: true,
  sms_reset_enabled: false,
};
const SENT = { expires_at: '2026-10-25T10:10:00Z', phone_hint: HINT };

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function startVerification(user: ReturnType<typeof userEvent.setup>) {
  const number = screen.getByLabelText('Cep telefonu numarası');
  await user.type(number, NUMBER);
  await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Doğrulama kodu gönder' }));
}

describe('PhoneSection', () => {
  it('Go SMS sunmuyorsa (sms_available=false) bölüm yok', () => {
    renderWithProviders(<PhoneSection available={false} phone={PHONE} reauth="password" />);
    expect(screen.queryByRole('heading', { name: 'Telefon numarası' })).toBeNull();
    expect(document.body.innerHTML).not.toContain(HINT);
  });

  it('numara ekle: numara + parola → maskeli numaraya kod → doğrula; tam numara ekranda, depoda, adreste kalmaz', async () => {
    const start = recorder();
    const confirm = recorder();
    server.use(
      getStartPhoneVerificationMockHandler(async (info) => (await start.record(info), SENT)),
      getConfirmPhoneVerificationMockHandler(async (info) => (await confirm.record(info), PHONE)),
    );
    renderWithProviders(<PhoneSection available reauth="password" />);
    const user = userEvent.setup();
    expect(screen.getByText('Kayıtlı telefon numaran yok.')).toBeTruthy();
    const number = screen.getByLabelText('Cep telefonu numarası');
    expect(number.getAttribute('type')).toBe('tel');
    expect(number.getAttribute('autocomplete')).toBe('tel');

    await startVerification(user);
    const title = await screen.findByRole('heading', { name: 'Doğrulama kodunu gir' });
    expect(document.activeElement).toBe(title);
    expect(screen.getByRole('status').textContent).toContain(HINT);
    expect(document.body.innerHTML).not.toContain(NUMBER);
    expect(start.bodies).toEqual([{ phone: NUMBER, reauth: { password: PASSWORD } }]);

    const code = screen.getByLabelText('SMS kodu');
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    expect(code.getAttribute('inputmode')).toBe('numeric');
    await user.type(code, '123456');
    await user.click(screen.getByRole('button', { name: 'Numarayı doğrula' }));

    expect(await screen.findByText('Numaran doğrulandı.')).toBeTruthy();
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    // Kod kanıttır: onay gövdesinde yeniden doğrulama kanıtı yok.
    expect(confirm.bodies).toEqual([{ code: '123456' }]);
    expect(document.body.innerHTML).not.toContain(NUMBER);
    expect(document.body.innerHTML).not.toContain('123456');
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain('987');
  });

  it('TOTP’lu hesapta kanıt uygulamadaki kod', async () => {
    const start = recorder();
    server.use(
      getStartPhoneVerificationMockHandler(async (info) => (await start.record(info), SENT)),
    );
    renderWithProviders(<PhoneSection available reauth="totp" />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Cep telefonu numarası'), NUMBER);
    await user.type(screen.getByLabelText('Doğrulama kodu'), '654321');
    await user.click(screen.getByRole('button', { name: 'Doğrulama kodu gönder' }));
    await screen.findByRole('heading', { name: 'Doğrulama kodunu gir' });
    expect(start.bodies).toEqual([{ phone: NUMBER, reauth: { totp_code: '654321' } }]);
  });

  it('yeniden gönder: geri sayım bitince numara formuna döner; numara yerinde, kanıt baştan', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      server.use(getStartPhoneVerificationMockHandler(SENT));
      renderWithProviders(<PhoneSection available reauth="password" />);
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await startVerification(user);
      const resend = await screen.findByRole('button', { name: 'Kod gelmedi mi? Yeniden gönder' });
      expect(resend.getAttribute('aria-disabled')).toBe('true');
      await user.click(resend);
      expect(screen.getByLabelText('SMS kodu')).toBeTruthy();

      await act(() => vi.advanceTimersByTimeAsync(RESEND_SECONDS * 1000));
      await user.click(screen.getByRole('button', { name: 'Kod gelmedi mi? Yeniden gönder' }));
      expect((screen.getByLabelText('Cep telefonu numarası') as HTMLInputElement).value).toBe(
        NUMBER,
      );
      expect((screen.getByLabelText('Mevcut parolan') as HTMLInputElement).value).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('geçersiz numara (422) alanda; 429 + Retry-After bekleme iletisi ve kilit (WEB-067)', async () => {
    server.use(
      problem('post', '/api/v1/me/phone', {
        code: 'identity.invalid_phone',
        status: 422,
        errors: [{ location: 'body.phone', message: 'not a Turkish mobile number' }],
      }),
    );
    renderWithProviders(<PhoneSection available reauth="password" />);
    const user = userEvent.setup();
    await startVerification(user);
    await waitFor(() =>
      expect(screen.getByLabelText('Cep telefonu numarası').getAttribute('aria-invalid')).toBe(
        'true',
      ),
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Geçerli bir Türkiye cep telefonu numarası yaz',
    );

    let calls = 0;
    server.use(
      http.post('*/api/v1/me/phone', () => {
        calls += 1;
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:rate_limited',
            title: 'rate_limited',
            status: 429,
            code: 'rate_limited',
          },
          {
            status: 429,
            headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '45' },
          },
        );
      }),
    );
    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    const submit = screen.getByRole('button', { name: 'Doğrulama kodu gönder' });
    await user.click(submit);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Çok fazla kod istendi'),
    );
    expect(screen.getByRole('alert').textContent).toContain('45 sn sonra tekrar dene.');
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    expect(submit.getAttribute('aria-describedby')).toBeTruthy();
    await user.click(submit);
    expect(calls).toBe(1);
  });

  it('Retry-After’sız 429: bekleme yok, Go kodunun metni', async () => {
    server.use(problem('post', '/api/v1/me/phone', { code: 'rate_limited', status: 429 }));
    renderWithProviders(<PhoneSection available reauth="password" />);
    const user = userEvent.setup();
    await startVerification(user);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Çok fazla deneme yaptın'),
    );
    expect(screen.queryByText(/sonra tekrar dene/)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Doğrulama kodu gönder' }).getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('numara başka hesapta doğrulandıysa (409) onayda Go’nun iletisi', async () => {
    server.use(
      getStartPhoneVerificationMockHandler(SENT),
      problem('post', '/api/v1/me/phone/confirm', { code: 'identity.phone_taken', status: 409 }),
    );
    renderWithProviders(<PhoneSection available reauth="password" />);
    const user = userEvent.setup();
    await startVerification(user);
    await user.type(await screen.findByLabelText('SMS kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Numarayı doğrula' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Bu numara başka bir hesapta doğrulanmış.',
    );
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('numara varken yalnız maskeli ipucu; kaldır yeniden doğrulama kanıtı ister', async () => {
    const remove = recorder();
    server.use(getRemoveMyPhoneMockHandler((info) => remove.record(info)));
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="password" />);
    const user = userEvent.setup();
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(screen.queryByLabelText('Cep telefonu numarası')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Numarayı kaldır' }));
    const region = screen.getByRole('region', { name: 'Numarayı kaldır' });
    expect(document.activeElement).toBe(within(region).getByRole('heading'));
    await user.type(within(region).getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(within(region).getByRole('button', { name: 'Numarayı kaldır' }));
    expect(await screen.findByText('Numaran kaldırıldı.')).toBeTruthy();
    expect(remove.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('SMS ile iki adımlı giriş: ikinci adımı zorunlu role açma sunulmaz, nedeni yazar', () => {
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="totp" mfaRequiredByRole />);
    const region = screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' });
    expect(within(region).getByText(/^Kapalı/)).toBeTruthy();
    expect(within(region).getByText(/SMS ile iki adımlı giriş açılamaz/)).toBeTruthy();
    expect(within(region).queryByRole('button')).toBeNull();
    expect(within(region).queryByRole('textbox')).toBeNull();
  });

  it('SMS ile iki adımlı giriş: zorunlu rolde açık kalmış adım kapatılır', async () => {
    const disable = recorder();
    server.use(getDisableSmsMfaMockHandler((info) => disable.record(info)));
    renderWithProviders(
      <PhoneSection
        available
        phone={{ ...PHONE, sms_mfa_enabled: true }}
        reauth="totp"
        mfaRequiredByRole
      />,
    );
    const region = screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' });
    expect(within(region).queryByText(/açılamaz/)).toBeNull();
    const user = userEvent.setup();
    await user.type(within(region).getByLabelText('Doğrulama kodu'), '654321');
    await user.click(within(region).getByRole('button', { name: 'SMS ile girişi kapat' }));
    expect(await screen.findByText('SMS ile iki adımlı giriş kapatıldı.')).toBeTruthy();
    expect(disable.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
  });

  it('SMS ile iki adımlı giriş: sayfa eskiyse 409 rol metni', async () => {
    server.use(
      problem('post', '/api/v1/me/mfa/sms', {
        code: 'identity.sms_mfa_not_allowed',
        status: 409,
      }),
    );
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="totp" />);
    const user = userEvent.setup();
    const region = screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' });
    expect(within(region).getByText(/Kapalı/)).toBeTruthy();
    await user.type(within(region).getByLabelText('Doğrulama kodu'), '654321');
    await user.click(within(region).getByRole('button', { name: 'SMS ile girişi aç' }));
    expect((await within(region).findByRole('alert')).textContent).toContain(
      'Rolün gereği yalnız kimlik doğrulama uygulamasını kullanabilirsin',
    );
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('SMS ile iki adımlı giriş: aç ve kapat kanıtla', async () => {
    const enable = recorder();
    const disable = recorder();
    server.use(
      getEnableSmsMfaMockHandler((info) => enable.record(info)),
      getDisableSmsMfaMockHandler((info) => disable.record(info)),
    );
    const { unmount } = renderWithProviders(
      <PhoneSection available phone={PHONE} reauth="password" />,
    );
    const user = userEvent.setup();
    let region = screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' });
    await user.type(within(region).getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(within(region).getByRole('button', { name: 'SMS ile girişi aç' }));
    expect(await screen.findByText('SMS ile iki adımlı giriş açıldı.')).toBeTruthy();
    expect(enable.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    unmount();

    // Parola kanıtıyla kapatma mevcut numaraya kod da ister (BE-186): `phone-code.test.tsx`.
    renderWithProviders(
      <PhoneSection available phone={{ ...PHONE, sms_mfa_enabled: true }} reauth="totp" />,
    );
    region = screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' });
    expect(within(region).getByText(/Açık/)).toBeTruthy();
    await user.type(within(region).getByLabelText('Doğrulama kodu'), '654321');
    await user.click(within(region).getByRole('button', { name: 'SMS ile girişi kapat' }));
    expect(await screen.findByText('SMS ile iki adımlı giriş kapatıldı.')).toBeTruthy();
    expect(disable.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
  });

  it.each([true, false])(
    'numara değiştirme ve kaldırma: diğer oturumlar yalnız SMS adımı açıksa kapanır (%s)',
    async (sms_mfa_enabled) => {
      renderWithProviders(
        <PhoneSection available phone={{ ...PHONE, sms_mfa_enabled }} reauth="totp" />,
      );
      const user = userEvent.setup();
      for (const name of ['Numarayı değiştir', 'Numarayı kaldır']) {
        await user.click(screen.getByRole('button', { name }));
        const note = within(screen.getByRole('region', { name })).queryByText(
          'Bu işlem diğer cihazlardaki oturumlarını kapatır.',
        );
        expect(note !== null, name).toBe(sms_mfa_enabled);
      }
    },
  );
});
