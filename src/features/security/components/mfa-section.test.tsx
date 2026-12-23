// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmTotpMockHandler,
  getDisableTotpMockHandler,
  getEnrollTotpMockHandler,
  getRegenerateRecoveryCodesMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { qrPath } from '@/components/qr-code';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { groupSecret } from './authenticator-step';
import { MfaSection } from './mfa-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const CODES = ['aaaa-bbbb', 'cccc-dddd', 'eeee-ffff'];
const PASSWORD = 'uzun-ve-ozel-bir-parola';

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('MfaSection: kurulum', () => {
  it('parola → sır bir kez görünür → kod + parola ile onay → kurtarma kodları bir kez; hiçbir yerde saklanmaz', async () => {
    const enroll = recorder();
    const confirm = recorder();
    server.use(
      getEnrollTotpMockHandler(async (info) => {
        await enroll.record(info);
        return { secret_base32: SECRET, otpauth_uri: `otpauth://totp/Koro:x?secret=${SECRET}` };
      }),
      getConfirmTotpMockHandler(async (info) => {
        await confirm.record(info);
        return { recovery_codes: CODES };
      }),
    );
    renderWithProviders(<MfaSection enabled={false} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Kurulumu başlat' }));

    const secretTitle = await screen.findByRole('heading', { name: 'Anahtarı uygulamana ekle' });
    expect(document.activeElement).toBe(secretTitle);
    expect(screen.getByText('Bu işlem diğer cihazlardaki oturumlarını kapatır.')).toBeTruthy();
    expect(screen.getByText(groupSecret(SECRET))).toBeTruthy();
    // otpauth:// URI'si yalnız QR deseni olarak çizilir: bağlantı ya da metin olarak sayfada yok (Q-19)
    const qr = screen.getByRole('img', {
      name: 'Kimlik doğrulama uygulamasıyla okutulacak QR kod',
    });
    expect(qr.tagName.toLowerCase()).toBe('svg');
    expect(qr.querySelector('path')?.getAttribute('d')).toBe(
      qrPath(`otpauth://totp/Koro:x?secret=${SECRET}`).path,
    );
    expect(document.body.innerHTML).not.toContain('otpauth');
    expect(document.querySelector('a[href], img, [style]')).toBeNull();
    expect(enroll.bodies).toEqual([{ reauth: { password: PASSWORD } }]);

    await user.type(screen.getByLabelText('Uygulamadaki kod'), '123456');
    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Doğrula ve aç' }));

    const codesTitle = await screen.findByRole('heading', { name: 'Kurtarma kodların' });
    expect(document.activeElement).toBe(codesTitle);
    expect(confirm.bodies).toEqual([{ code: '123456', reauth: { password: PASSWORD } }]);
    for (const code of CODES) expect(screen.getByText(code)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(SECRET);

    await user.click(screen.getByRole('button', { name: 'Kodları kaydettim' }));
    await waitFor(() => expect(screen.queryByText(CODES[0]!)).toBeNull());
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(document.body.innerHTML).not.toContain(CODES[0]);
    // tarayıcı deposunda iz yok; URL'de iz yok
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(SECRET);
  });

  it('yanlış kod: Go’nun iletisi, sır ekranda kalır', async () => {
    server.use(
      getEnrollTotpMockHandler({ secret_base32: SECRET, otpauth_uri: 'otpauth://x' }),
      problem('post', '/api/v1/me/mfa/totp/confirm', {
        code: 'identity.invalid_mfa_code',
        status: 422,
      }),
    );
    renderWithProviders(<MfaSection enabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Kurulumu başlat' }));
    await user.type(await screen.findByLabelText('Uygulamadaki kod'), '000000');
    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Doğrula ve aç' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Kod geçersiz');
    expect(screen.getByText(groupSecret(SECRET))).toBeTruthy();
  });

  it('kurulumdan vazgeçince sır ekrandan (ve bellekten) gider', async () => {
    server.use(getEnrollTotpMockHandler({ secret_base32: SECRET, otpauth_uri: 'otpauth://x' }));
    renderWithProviders(<MfaSection enabled={false} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Kurulumu başlat' }));
    await user.click(await screen.findByRole('button', { name: 'Kurulumdan vazgeç' }));
    expect(document.body.innerHTML).not.toContain(groupSecret(SECRET));
    expect(screen.getByRole('button', { name: 'Kurulumu başlat' })).toBeTruthy();
  });
});

describe('MfaSection: açıkken', () => {
  it('kurtarma kodlarını yenileme TOTP kanıtı ister; kodlar bir kez gösterilir', async () => {
    const calls = recorder();
    server.use(
      getRegenerateRecoveryCodesMockHandler(async (info) => {
        await calls.record(info);
        return { recovery_codes: CODES };
      }),
    );
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    const [regenerate] = screen.getAllByLabelText('Doğrulama kodu');
    await user.type(regenerate!, '654321');
    await user.click(screen.getByRole('button', { name: 'Yeni kodlar üret' }));
    expect(await screen.findByText(CODES[1]!)).toBeTruthy();
    expect(calls.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
  });

  it('kapatma: TOTP kanıtı, başarıda sayfa verisi yenilenir; rol zorunluluğunda Go’nun iletisi', async () => {
    const calls = recorder();
    server.use(getDisableTotpMockHandler((info) => calls.record(info)));
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    const [, disable] = screen.getAllByLabelText('Doğrulama kodu');
    await user.type(disable!, '111111');
    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls.bodies).toEqual([{ reauth: { totp_code: '111111' } }]);

    server.use(
      problem('post', '/api/v1/me/mfa/totp/disable', {
        code: 'identity.mfa_required_by_role',
        status: 409,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Rolün gereği iki adımlı');
  });

  it('ikinci adımı zorunlu rol: kapatma formu yerine nedeni; yenileme ve değiştirme yerinde', () => {
    renderWithProviders(<MfaSection enabled requiredByRole />);
    expect(screen.getByText('Rolün gereği iki adımlı doğrulamayı kapatamazsın.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kapat' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'İki adımlı doğrulamayı kapat' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Yeni kodlar üret' })).toBeTruthy();
    expect(screen.getByRole('button', { name: tr.security.mfa.change.title })).toBeTruthy();
  });

  it('ikinci adımı zorunlu rol, uygulama kapalı: kurulum bugünkü gibi', () => {
    renderWithProviders(<MfaSection enabled={false} requiredByRole />);
    expect(screen.getByRole('button', { name: tr.security.mfa.enrollSubmit })).toBeTruthy();
    expect(screen.queryByText('Rolün gereği iki adımlı doğrulamayı kapatamazsın.')).toBeNull();
  });

  it('TOTP kodu biçimi istemcide de denetlenir (kurtarma kodu kabul edilmez)', async () => {
    let calls = 0;
    server.use(getDisableTotpMockHandler(() => void (calls += 1)));
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    const [, disable] = screen.getAllByLabelText('Doğrulama kodu');
    await user.type(disable!, 'aaaa-bbbb');
    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(calls).toBe(0);
  });
});

describe('groupSecret', () => {
  it('dörtlü gruplar, değer değişmez', () => {
    expect(groupSecret('ABCDEFGHIJ')).toBe('ABCD EFGH IJ');
    expect(groupSecret('ABCD EFGH').replace(/ /g, '')).toBe('ABCDEFGH');
  });
});
