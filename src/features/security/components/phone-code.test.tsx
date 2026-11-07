// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDisableSmsMfaMockHandler,
  getRemoveMyPhoneMockHandler,
  getSendPhoneChangeCodeMockHandler,
  getStartPhoneVerificationMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { PhoneSection } from './phone-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const HINT = '***21';
const NUMBER = '0544 987 65 21';
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const CODE = '246810';
const OFF = {
  number_hint: HINT,
  verified_at: '2026-10-20T10:00:00Z',
  sms_mfa_enabled: false,
  sms_reset_allowed: true,
  sms_reset_enabled: false,
};
const STEP_ON = { ...OFF, sms_mfa_enabled: true, sms_reset_allowed: false };
const SENT = { expires_at: '2026-10-25T10:10:00Z', phone_hint: HINT };
const CODE_LABEL = 'Mevcut numaraya gelen kod';
const SEND = 'Mevcut numaraya kod gönder';

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function openRemove(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Numarayı kaldır' }));
  return within(screen.getByRole('region', { name: 'Numarayı kaldır' }));
}

async function sendCode(user: ReturnType<typeof userEvent.setup>, form: ReturnType<typeof within>) {
  await user.type(form.getByLabelText('Mevcut parolan'), PASSWORD);
  await user.click(form.getByRole('button', { name: SEND }));
}

describe('telefon faktörü değişiminde kod (BE-186, WEB-074)', () => {
  it('SMS adımı kapalıysa kod adımı yok, gövdede phone_code yok', async () => {
    const remove = recorder();
    server.use(getRemoveMyPhoneMockHandler((info) => remove.record(info)));
    renderWithProviders(<PhoneSection available phone={OFF} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    expect(form.queryByRole('button', { name: SEND })).toBeNull();
    expect(form.queryByLabelText(CODE_LABEL)).toBeNull();
    await user.type(form.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await screen.findByText('Numaran kaldırıldı.');
    expect(remove.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
  });

  it('TOTP’lu hesapta adım hiç görünmez: değiştir, kaldır, SMS adımını kapat', async () => {
    const remove = recorder();
    server.use(getRemoveMyPhoneMockHandler((info) => remove.record(info)));
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="totp" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Numarayı değiştir' }));
    const form = await openRemove(user);
    expect(screen.queryByRole('button', { name: SEND })).toBeNull();
    expect(screen.queryByLabelText(CODE_LABEL)).toBeNull();
    expect(screen.queryByText(/Telefonuna erişemiyorsan/)).toBeNull();
    await user.type(form.getByLabelText('Doğrulama kodu'), '654321');
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await screen.findByText('Numaran kaldırıldı.');
    expect(remove.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
  });

  it('kaldır: önce kanıt, sonra mevcut numaraya kod; asıl çağrı ikisini taşır', async () => {
    const send = recorder();
    const remove = recorder();
    server.use(
      getSendPhoneChangeCodeMockHandler(async (info) => (await send.record(info), SENT)),
      getRemoveMyPhoneMockHandler((info) => remove.record(info)),
    );
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    expect(form.getByText('Telefonuna erişemiyorsan destekle iletişime geç.')).toBeTruthy();
    const code = form.getByLabelText(CODE_LABEL);
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    expect(code.getAttribute('inputmode')).toBe('numeric');

    // Kanıtsız kod istenmez: istek yok, odak kanıt alanında.
    await user.click(form.getByRole('button', { name: SEND }));
    await waitFor(() => expect(document.activeElement).toBe(form.getByLabelText('Mevcut parolan')));
    expect(send.bodies).toEqual([]);

    await user.type(form.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(form.getByRole('button', { name: SEND }));
    expect((await form.findByRole('status')).textContent).toContain(HINT);
    expect(send.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
    const again = form.getByRole('button', { name: 'Mevcut numaraya yeni kod gönder' });
    expect(again.getAttribute('aria-disabled')).toBe('true');
    expect(remove.bodies).toEqual([]);

    await user.type(code, CODE);
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await screen.findByText('Numaran kaldırıldı.');
    expect(remove.bodies).toEqual([{ reauth: { password: PASSWORD }, phone_code: CODE }]);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(CODE);
  });

  it('kod yazılmadan asıl çağrı yapılmaz', async () => {
    const remove = recorder();
    server.use(getRemoveMyPhoneMockHandler((info) => remove.record(info)));
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    await user.type(form.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await waitFor(() =>
      expect(form.getByLabelText(CODE_LABEL).getAttribute('aria-invalid')).toBe('true'),
    );
    expect(remove.bodies).toEqual([]);
  });

  it('numara değiştir: gövde numara + kanıt + kod; yeniden gönderimde kanıt ve kod baştan', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const start = recorder();
      server.use(
        getSendPhoneChangeCodeMockHandler(SENT),
        getStartPhoneVerificationMockHandler(async (info) => (await start.record(info), SENT)),
      );
      renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole('button', { name: 'Numarayı değiştir' }));
      const form = within(screen.getByRole('region', { name: 'Numarayı değiştir' }));
      await user.type(form.getByLabelText('Cep telefonu numarası'), NUMBER);
      await sendCode(user, form);
      await form.findByRole('status');
      await user.type(form.getByLabelText(CODE_LABEL), CODE);
      await user.click(form.getByRole('button', { name: 'Doğrulama kodu gönder' }));
      await screen.findByRole('heading', { name: 'Doğrulama kodunu gir' });
      expect(start.bodies).toEqual([
        { phone: NUMBER, reauth: { password: PASSWORD }, phone_code: CODE },
      ]);

      await vi.advanceTimersByTimeAsync(31_000);
      await user.click(screen.getByRole('button', { name: 'Kod gelmedi mi? Yeniden gönder' }));
      const again = within(screen.getByRole('region', { name: 'Numarayı değiştir' }));
      expect((again.getByLabelText('Cep telefonu numarası') as HTMLInputElement).value).toBe(
        NUMBER,
      );
      expect((again.getByLabelText('Mevcut parolan') as HTMLInputElement).value).toBe('');
      expect((again.getByLabelText(CODE_LABEL) as HTMLInputElement).value).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('SMS adımını kapat: kanıt + kod', async () => {
    const disable = recorder();
    server.use(
      getSendPhoneChangeCodeMockHandler(SENT),
      getDisableSmsMfaMockHandler((info) => disable.record(info)),
    );
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = within(screen.getByRole('region', { name: 'SMS ile iki adımlı giriş' }));
    await sendCode(user, form);
    await form.findByRole('status');
    await user.type(form.getByLabelText(CODE_LABEL), CODE);
    await user.click(form.getByRole('button', { name: 'SMS ile girişi kapat' }));
    await screen.findByText('SMS ile iki adımlı giriş kapatıldı.');
    expect(disable.bodies).toEqual([{ reauth: { password: PASSWORD }, phone_code: CODE }]);
  });

  it('yanlış kod (422): alan hatası, alan boşalır, kendiliğinden yinelenmez', async () => {
    let calls = 0;
    server.use(
      getSendPhoneChangeCodeMockHandler(SENT),
      http.post('*/api/v1/me/phone/remove', () => {
        calls += 1;
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:identity.invalid_sms_code',
            title: 'invalid',
            status: 422,
            code: 'identity.invalid_sms_code',
            errors: [{ location: 'body.phone_code', message: 'is wrong, used or expired' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }),
    );
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    await sendCode(user, form);
    await form.findByRole('status');
    const code = form.getByLabelText(CODE_LABEL) as HTMLInputElement;
    await user.type(code, CODE);
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'));
    expect(form.getByRole('alert').textContent).toContain('Kod geçersiz');
    expect(code.value).toBe('');
    expect(calls).toBe(1);

    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'));
    expect(calls).toBe(1);
  });

  it('sayfa verisi eski, Go kod ister (403): adım açılır, odak kod alanında', async () => {
    server.use(
      http.post('*/api/v1/me/phone/remove', () =>
        HttpResponse.json(
          {
            type: 'urn:koro:problem:identity.phone_code_required',
            title: 'required',
            status: 403,
            code: 'identity.phone_code_required',
          },
          { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderWithProviders(<PhoneSection available phone={OFF} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    await user.type(form.getByLabelText('Mevcut parolan'), PASSWORD);
    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    const code = await form.findByLabelText(CODE_LABEL);
    await waitFor(() => expect(document.activeElement).toBe(code));
    expect(form.getByRole('alert').textContent).toContain('mevcut numarana gönderilen kodu');
    expect(form.getByRole('button', { name: SEND })).toBeTruthy();
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('Go kod gerekmiyor derse (409) adım kapanır; asıl çağrı kullanıcının düğmesiyle kodsuz gider', async () => {
    const remove = recorder();
    server.use(
      problem('post', '/api/v1/me/phone/change-code', {
        code: 'identity.phone_code_not_required',
        status: 409,
      }),
      getRemoveMyPhoneMockHandler((info) => remove.record(info)),
    );
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    await sendCode(user, form);
    expect((await form.findByRole('status')).textContent).toContain('artık kod gerekmiyor');
    expect(form.queryByLabelText(CODE_LABEL)).toBeNull();
    expect(remove.bodies).toEqual([]);

    await user.click(form.getByRole('button', { name: 'Numarayı kaldır' }));
    await screen.findByText('Numaran kaldırıldı.');
    expect(remove.bodies).toEqual([{ reauth: { password: PASSWORD } }]);
  });

  it('kod gönderimi: yanlış kanıt (403) ve 429 + Retry-After kilidi', async () => {
    server.use(
      problem('post', '/api/v1/me/phone/change-code', {
        code: 'identity.reauth_failed',
        status: 403,
      }),
    );
    renderWithProviders(<PhoneSection available phone={STEP_ON} reauth="password" />);
    const user = userEvent.setup();
    const form = await openRemove(user);
    await sendCode(user, form);
    expect((await form.findByRole('alert')).textContent).toContain('Parola ya da doğrulama kodu');

    let calls = 0;
    server.use(
      http.post('*/api/v1/me/phone/change-code', () => {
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
    const button = form.getByRole('button', { name: SEND });
    await user.click(button);
    await waitFor(() =>
      expect(form.getByRole('alert').textContent).toContain('Çok fazla kod istendi'),
    );
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    expect(calls).toBe(1);
  });
});
