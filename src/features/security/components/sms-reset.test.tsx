// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmPhoneVerificationMockHandler,
  getDisableSmsPasswordResetMockHandler,
  getEnableSmsMfaMockHandler,
  getEnableSmsPasswordResetMockHandler,
  getStartPhoneVerificationMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { PhoneSection } from './phone-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const HINT = '***21';
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const PHONE = {
  number_hint: HINT,
  verified_at: '2026-10-20T10:00:00Z',
  sms_mfa_enabled: false,
  sms_reset_allowed: true,
  sms_reset_enabled: false,
};
const ON = { ...PHONE, sms_reset_enabled: true };
const SENT = { expires_at: '2026-10-25T10:10:00Z', phone_hint: HINT };
const TITLE = 'SMS ile parola sıfırlama';
const region = () => screen.getByRole('region', { name: TITLE });

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('SMS ile parola sıfırlama (BE-186, WEB-074)', () => {
  it('numara yoksa tercih yok', () => {
    renderWithProviders(<PhoneSection available reauth="password" />);
    expect(screen.queryByRole('region', { name: TITLE })).toBeNull();
  });

  it('varsayılan kapalı; metin dürüst; açmak kanıt ister, sonra sayfa yenilenir', async () => {
    const enable = recorder();
    server.use(getEnableSmsPasswordResetMockHandler((info) => enable.record(info)));
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="password" />);
    const user = userEvent.setup();
    const card = within(region());
    expect(card.getByText(/^Kapalı: parola sıfırlama bağlantısı e-postana gider/)).toBeTruthy();
    expect(card.getByText(/Parola normalde e-postayla sıfırlanır/)).toBeTruthy();
    expect(card.getByText(/bu seçenek kapalı gelir/)).toBeTruthy();
    expect(card.getByText(/telefon hattına erişen biri .*parolanı sıfırlayabilir/)).toBeTruthy();
    expect(card.getByText(/yedi gün sonra çalışır/)).toBeTruthy();
    expect(card.getByText(/\(TOTP\)/)).toBeTruthy();

    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı aç' }));
    expect(await card.findByRole('alert')).toBeTruthy();
    expect(enable.bodies).toEqual([]);

    await user.type(card.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı aç' }));
    expect(await screen.findByText(/SMS ile parola sıfırlama açıldı/)).toBeTruthy();
    expect(enable.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it('TOTP’lu hesapta kanıt uygulamadaki kod', async () => {
    const enable = recorder();
    server.use(getEnableSmsPasswordResetMockHandler((info) => enable.record(info)));
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="totp" />);
    const user = userEvent.setup();
    const card = within(region());
    await user.type(card.getByLabelText('Doğrulama kodu'), '654321');
    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı aç' }));
    await screen.findByText(/SMS ile parola sıfırlama açıldı/);
    expect(enable.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
  });

  it('açık ve bekleme sürüyor: başlayacağı tarih; kapatmak kanıt ister', async () => {
    const disable = recorder();
    server.use(getDisableSmsPasswordResetMockHandler((info) => disable.record(info)));
    renderWithProviders(
      <PhoneSection
        available
        phone={{ ...ON, sms_reset_active_from: '2099-01-08T10:00:00Z' }}
        reauth="password"
      />,
    );
    const user = userEvent.setup();
    const card = within(region());
    expect(card.getByText(/2099.*tarihinden itibaren çalışır/)).toBeTruthy();
    await user.type(card.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı kapat' }));
    expect(await screen.findByText(/SMS ile parola sıfırlama kapatıldı/)).toBeTruthy();
    expect(disable.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
  });

  it('bekleme bittiyse tarih yok', () => {
    renderWithProviders(
      <PhoneSection
        available
        phone={{ ...ON, sms_reset_active_from: '2020-01-08T10:00:00Z' }}
        reauth="password"
      />,
    );
    const card = within(region());
    expect(card.getByText(/^Açık: parolanı e-posta yerine SMS koduyla/)).toBeTruthy();
    expect(card.queryByText(/tarihinden itibaren/)).toBeNull();
  });

  it('SMS adımı açıkken kullanılamaz: form yok, neden yazar', () => {
    renderWithProviders(
      <PhoneSection
        available
        phone={{ ...PHONE, sms_mfa_enabled: true, sms_reset_allowed: false }}
        reauth="totp"
      />,
    );
    const card = within(region());
    expect(card.getByText('SMS ile iki adımlı giriş açıkken kullanılamaz.')).toBeTruthy();
    expect(card.queryByRole('button')).toBeNull();
    expect(card.queryByLabelText('Doğrulama kodu')).toBeNull();
  });

  it('rol nedeniyle kullanılamaz: rol ya da kurum adı yazılmaz', () => {
    renderWithProviders(
      <PhoneSection available phone={{ ...PHONE, sms_reset_allowed: false }} reauth="password" />,
    );
    const card = within(region());
    expect(card.getByText('Hesabındaki rol nedeniyle kullanılamaz.')).toBeTruthy();
    expect(card.queryByRole('button')).toBeNull();
    expect(region().textContent).not.toMatch(/admin|recruiter|kulüp|şirket/i);
  });

  it('açık tercih izin kalkmış olsa da kapatılabilir', () => {
    renderWithProviders(
      <PhoneSection available phone={{ ...ON, sms_reset_allowed: false }} reauth="password" />,
    );
    expect(
      within(region()).getByRole('button', { name: 'SMS ile sıfırlamayı kapat' }),
    ).toBeTruthy();
  });

  it('409 izin yok: Go’nun iletisi ve sayfa yenilenir; yanlış kanıtta yenilenmez', async () => {
    server.use(
      problem('post', '/api/v1/me/phone/sms-reset', {
        code: 'identity.reauth_failed',
        status: 403,
      }),
    );
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="password" />);
    const user = userEvent.setup();
    const card = within(region());
    await user.type(card.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı aç' }));
    expect((await card.findByRole('alert')).textContent).toContain('Parola ya da doğrulama kodu');
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();

    server.use(
      problem('post', '/api/v1/me/phone/sms-reset', {
        code: 'identity.sms_reset_not_allowed',
        status: 409,
      }),
    );
    await user.click(card.getByRole('button', { name: 'SMS ile sıfırlamayı aç' }));
    await vi.waitFor(() =>
      expect(card.getByRole('alert').textContent).toContain(
        'Bu hesapta SMS ile parola sıfırlama kullanılamaz.',
      ),
    );
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('SMS adımını açarken uyarı; açılınca tercihin kapandığı söylenir', async () => {
    server.use(getEnableSmsMfaMockHandler());
    renderWithProviders(<PhoneSection available phone={ON} reauth="password" />);
    const user = userEvent.setup();
    const card = within(screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' }));
    expect(card.getByText(/SMS ile parola sıfırlama kapanır/)).toBeTruthy();
    await user.type(card.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(card.getByRole('button', { name: 'SMS ile girişi aç' }));
    expect(
      await screen.findByText('SMS ile iki adımlı giriş açıldı. SMS ile parola sıfırlama kapandı.'),
    ).toBeTruthy();
  });

  it('tercih kapalıyken SMS adımı uyarısı yok', () => {
    renderWithProviders(<PhoneSection available phone={PHONE} reauth="password" />);
    const card = within(screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' }));
    expect(card.queryByText(/SMS ile parola sıfırlama kapanır/)).toBeNull();
  });

  async function changeNumber(confirmed: typeof PHONE) {
    server.use(
      getStartPhoneVerificationMockHandler(SENT),
      getConfirmPhoneVerificationMockHandler(confirmed),
    );
    renderWithProviders(<PhoneSection available phone={ON} reauth="totp" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Numarayı değiştir' }));
    const form = within(screen.getByRole('region', { name: 'Numarayı değiştir' }));
    await user.type(form.getByLabelText('Cep telefonu numarası'), '0544 987 65 21');
    await user.type(form.getByLabelText('Doğrulama kodu'), '654321');
    await user.click(form.getByRole('button', { name: 'Doğrulama kodu gönder' }));
    await user.type(await screen.findByLabelText('SMS kodu'), '123456');
    await user.click(screen.getByRole('button', { name: 'Numarayı doğrula' }));
  }

  it('numara değişince tercih kapandıysa söylenir', async () => {
    await changeNumber(PHONE);
    expect(await screen.findByText(/Numara değiştiği için SMS ile parola sıfırlama/)).toBeTruthy();
  });

  it('aynı numara yeniden doğrulanınca tercih açık kalır, bilgi yok', async () => {
    await changeNumber(ON);
    expect(await screen.findByText('Numaran doğrulandı.')).toBeTruthy();
  });
});
