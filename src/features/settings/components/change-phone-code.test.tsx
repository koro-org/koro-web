// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getChangeMyPasswordMockHandler,
  getRequestEmailChangeMockHandler,
  getSendPhoneChangeCodeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { EmailChangeForm } from './email-change-form';
import { PasswordChangeForm } from './password-change-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const P = tr.security.phoneCode;
const E = tr.errors.identity;
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const NEW_PASSWORD = 'bambaska-uzun-bir-parola';
const EMAIL = 'yeni@ornek.example';
const SMS = '246810';

type Account = { mfaEnabled: boolean; smsMfaEnabled: boolean };
const SMS_STEP: Account = { mfaEnabled: false, smsMfaEnabled: true };

/** İki form aynı kuralı uygular; farkları kanıtın alanı, yeni değer ve gövdedir. */
const FORMS = [
  {
    name: 'parola',
    path: '/api/v1/me/password',
    form: (account: Account) => <PasswordChangeForm {...account} />,
    proof: tr.settings.password.current,
    value: { label: tr.settings.password.new, text: NEW_PASSWORD },
    submit: tr.settings.password.submit,
    done: tr.settings.password.doneTitle,
    names: ['current_password', 'phone_code', 'new_password'],
    plainNames: ['current_password', 'new_password'],
    totpNames: ['current_password', 'new_password', 'reauth.totp_code'],
    body: { current_password: PASSWORD, new_password: NEW_PASSWORD },
    refusal: { code: 'identity.password_too_common', location: 'body.new_password' },
    message: E.password_too_common,
  },
  {
    name: 'e-posta',
    path: '/api/v1/me/email-change',
    form: (account: Account) => <EmailChangeForm currentEmail="deniz@ornek.example" {...account} />,
    proof: tr.security.reauth.password,
    value: { label: tr.settings.email.newEmail, text: EMAIL },
    submit: tr.settings.email.submit,
    done: tr.settings.email.sentTitle,
    names: ['new_email', 'reauth.password', 'phone_code'],
    plainNames: ['new_email', 'reauth.password'],
    totpNames: ['new_email', 'reauth.totp_code'],
    body: { new_email: EMAIL, reauth: { password: PASSWORD } },
    refusal: { code: 'identity.invalid_email', location: 'body.new_email' },
    message: E.invalid_email,
  },
];

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole('button', { name });
const inputs = () => [...document.querySelectorAll('input')].map((input) => input.name);

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe.each(FORMS)('$name değişikliğinde numaraya gelen kod (WEB-231)', (kind) => {
  function setup(account: Account) {
    const sent = recorder();
    const changed = recorder();
    const accept = () =>
      server.use(
        getChangeMyPasswordMockHandler((info) => changed.record(info)),
        getRequestEmailChangeMockHandler(async (info) => (await changed.record(info), {})),
      );
    server.use(
      getSendPhoneChangeCodeMockHandler(async (info) => {
        await sent.record(info);
        return { expires_at: '2026-12-23T12:00:00Z', phone_hint: '***67' };
      }),
    );
    accept();
    const { client } = renderWithProviders(kind.form(account));
    const user = userEvent.setup();
    const fill = async () => {
      await user.type(field(kind.value.label), kind.value.text);
      await user.type(field(kind.proof), PASSWORD);
    };
    const refuse = (code: string, status: number, location?: string) =>
      server.use(
        problem('post', kind.path, {
          code,
          status,
          ...(location ? { errors: [{ location, message: 'x' }] } : {}),
        }),
      );
    return { user, client, sent, changed, accept, fill, refuse };
  }

  it('alan baştan görünür; önce parola, sonra kod; asıl istek tek ve kodla gider', async () => {
    const { user, client, sent, changed, fill } = setup(SMS_STEP);
    expect(inputs()).toEqual(kind.names);
    expect(screen.getByText(P.intro)).toBeTruthy();

    // Parolasız kod istenmez, odak parola alanında.
    await user.click(button(P.send));
    await waitFor(() => expect(document.activeElement).toBe(field(kind.proof)));
    expect(sent.bodies).toEqual([]);

    await fill();
    await user.click(button(P.send));
    await screen.findByText(/\*\*\*67/);
    expect(sent.bodies).toEqual([{ reauth: { password: PASSWORD } }]);

    // Kodsuz asıl istek gitmez.
    await user.click(button(kind.submit));
    await waitFor(() => expect(field(P.code).getAttribute('aria-invalid')).toBe('true'));
    expect(changed.bodies).toEqual([]);

    await user.type(field(P.code), SMS);
    await user.click(button(kind.submit));
    await screen.findByRole('heading', { name: kind.done });
    expect(changed.bodies).toEqual([{ ...kind.body, phone_code: SMS }]);
    expect(sent.bodies).toHaveLength(1);
    // Kod ve parola istek önbelleğinde, depoda, adreste kalmaz.
    expect(client.getMutationCache().getAll()).toEqual([]);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(SMS);
  });

  it.each([
    ['SMS adımı kapalı', { mfaEnabled: false, smsMfaEnabled: false }, kind.plainNames],
    ['uygulama kurulu', { mfaEnabled: true, smsMfaEnabled: true }, kind.totpNames],
  ])('%s: form aynı kalır', (_, account, names) => {
    setup(account);
    expect(inputs()).toEqual(names);
    expect(screen.queryByText(P.intro)).toBeNull();
    expect(screen.queryByRole('button', { name: P.send })).toBeNull();
  });

  it('yanlış kod: yalnız kod alanı boşalır, ileti alanında, yeni SMS istenmez', async () => {
    const { user, sent, fill, refuse } = setup(SMS_STEP);
    await fill();
    await user.type(field(P.code), SMS);
    refuse('identity.invalid_sms_code', 422, 'body.phone_code');
    await user.click(button(kind.submit));
    expect((await screen.findByRole('alert')).textContent).toContain(
      `${P.code}: ${E.invalid_sms_code}`,
    );
    expect(field(P.code).value).toBe('');
    expect(field(P.code).getAttribute('aria-invalid')).toBe('true');
    expect(field(kind.proof).value).toBe(PASSWORD);
    expect(field(kind.value.label).value).toBe(kind.value.text);
    expect(sent.bodies).toEqual([]);
  });

  it('yeni değer reddedilirse kod kalır ve aynı kodla yeniden gönderilir', async () => {
    const { user, sent, changed, accept, fill, refuse } = setup(SMS_STEP);
    await fill();
    await user.type(field(P.code), SMS);
    refuse(kind.refusal.code, 422, kind.refusal.location);
    await user.click(button(kind.submit));
    expect((await screen.findByRole('alert')).textContent).toContain(
      `${kind.value.label}: ${kind.message}`,
    );
    expect(field(P.code).value).toBe(SMS);
    expect(field(P.code).getAttribute('aria-invalid')).not.toBe('true');

    accept();
    await user.click(button(kind.submit));
    await screen.findByRole('heading', { name: kind.done });
    expect(changed.bodies).toEqual([{ ...kind.body, phone_code: SMS }]);
    expect(sent.bodies).toEqual([]);
  });

  it('sayfa verisi eskiyse (403) hesap yenilenir, alan açılır ve odaklanır; girilenler kalır', async () => {
    const { user, changed, accept, fill, refuse } = setup({
      mfaEnabled: false,
      smsMfaEnabled: false,
    });
    await fill();
    refuse('identity.phone_code_required', 403);
    await user.click(button(kind.submit));
    await waitFor(() => expect(document.activeElement).toBe(field(P.code)));
    expect(screen.getByRole('alert').textContent).toContain(E.phone_code_required);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(inputs()).toEqual(kind.names);

    accept();
    await user.type(field(P.code), SMS);
    await user.click(button(kind.submit));
    await screen.findByRole('heading', { name: kind.done });
    expect(changed.bodies).toEqual([{ ...kind.body, phone_code: SMS }]);
  });

  it('kod artık gerekmiyorsa (409) alan kapanır, işlem kullanıcının düğmesiyle kodsuz gider', async () => {
    const { user, changed, fill } = setup(SMS_STEP);
    server.use(
      problem('post', '/api/v1/me/phone/change-code', {
        code: 'identity.phone_code_not_required',
        status: 409,
      }),
    );
    await fill();
    await user.click(button(P.send));
    await screen.findByText(P.notRequired);
    expect(inputs()).toEqual(kind.plainNames);
    expect(changed.bodies).toEqual([]);
    await user.click(button(kind.submit));
    await screen.findByRole('heading', { name: kind.done });
    expect(changed.bodies).toEqual([kind.body]);
  });
});
