// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmTotpMockHandler,
  getEnrollTotpMockHandler,
  getSendPhoneChangeCodeMockHandler,
  getStartTotpChangeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { groupSecret } from './authenticator-step';
import { MfaSection } from './mfa-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const M = tr.security.mfa;
const P = tr.security.phoneCode;
const E = tr.errors.identity;
const PASSWORD_LABEL = tr.security.reauth.password;
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const CODES = ['aaaa-bbbb', 'cccc-dddd'];
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const SMS = '246810';
const APP = '123456';
const CONFIRM = '/api/v1/me/mfa/totp/confirm';

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole('button', { name });
const inputs = () => [...document.querySelectorAll('input')].map((input) => input.name);

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

/** Kurulumu başlatır; onay adımı ekrandadır. Sayaçlar yalnız numaraya kod ve onay isteklerini toplar. */
async function setup(smsMfaEnabled: boolean) {
  const sent = recorder();
  const confirmed = recorder();
  server.use(
    getEnrollTotpMockHandler({ secret_base32: SECRET, otpauth_uri: 'otpauth://x' }),
    getSendPhoneChangeCodeMockHandler(async (info) => {
      await sent.record(info);
      return { expires_at: '2026-12-23T12:00:00Z', phone_hint: '***67' };
    }),
    getConfirmTotpMockHandler(async (info) => {
      await confirmed.record(info);
      return { recovery_codes: CODES };
    }),
  );
  renderWithProviders(<MfaSection enabled={false} smsMfaEnabled={smsMfaEnabled} />);
  const user = userEvent.setup();
  await user.type(field(PASSWORD_LABEL), PASSWORD);
  await user.click(button(M.enrollSubmit));
  await screen.findByRole('heading', { name: M.secretTitle });
  return { user, sent, confirmed };
}
type User = Awaited<ReturnType<typeof setup>>['user'];

async function fill(user: User) {
  await user.type(field(PASSWORD_LABEL), PASSWORD);
  await user.type(field(P.code), SMS);
  await user.type(field(M.code), APP);
}

const refuse = (code: string, status: number, headers?: Record<string, string>) =>
  server.use(problem('post', CONFIRM, { code, status }, { headers }));

describe('uygulama kurulumunda numaraya gelen kod (WEB-224)', () => {
  it('alan baştan görünür: parola → kod iste → numara kodu → uygulama kodu; tek onay isteği', async () => {
    const { user, sent, confirmed } = await setup(true);
    expect(inputs()).toEqual(['reauth.password', 'phone_code', 'code']);
    expect(screen.getByText(P.intro)).toBeTruthy();
    expect(sent.bodies).toEqual([]);
    expect(confirmed.bodies).toEqual([]);

    await user.type(field(PASSWORD_LABEL), PASSWORD);
    await user.click(button(P.send));
    await screen.findByText(/\*\*\*67/);
    expect(sent.bodies).toEqual([{ reauth: { password: PASSWORD } }]);

    // Kodsuz onay isteği gitmez.
    await user.type(field(M.code), APP);
    await user.click(button(M.confirmSubmit));
    await waitFor(() => expect(field(P.code).getAttribute('aria-invalid')).toBe('true'));
    expect(confirmed.bodies).toEqual([]);

    await user.type(field(P.code), SMS);
    await user.click(button(M.confirmSubmit));
    await screen.findByRole('heading', { name: M.codesTitle });
    expect(confirmed.bodies).toEqual([
      { code: APP, reauth: { password: PASSWORD }, phone_code: SMS },
    ]);
    expect(sent.bodies).toHaveLength(1);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(SMS);
  });

  it('yanlış numara kodu: yalnız o alan boşalır, ileti alanında', async () => {
    const { user } = await setup(true);
    await fill(user);
    refuse('identity.invalid_sms_code', 422);
    await user.click(button(M.confirmSubmit));
    expect((await screen.findByRole('alert')).textContent).toContain(
      `${P.code}: ${E.invalid_sms_code}`,
    );
    expect(field(P.code).value).toBe('');
    expect(field(P.code).getAttribute('aria-invalid')).toBe('true');
    expect(field(M.code).value).toBe(APP);
    expect(field(M.code).getAttribute('aria-invalid')).not.toBe('true');
    expect(field(PASSWORD_LABEL).value).toBe(PASSWORD);
    expect(screen.getByText(groupSecret(SECRET))).toBeTruthy();
  });

  it('yanlış uygulama kodu: numara kodu kalır ve yeniden istenmeden kullanılır', async () => {
    const { user, sent, confirmed } = await setup(true);
    await fill(user);
    refuse('identity.invalid_mfa_code', 422);
    await user.click(button(M.confirmSubmit));
    expect((await screen.findByRole('alert')).textContent).toContain(
      `${M.code}: ${E.invalid_mfa_code}`,
    );
    expect(field(P.code).value).toBe(SMS);
    expect(field(P.code).getAttribute('aria-invalid')).not.toBe('true');
    expect(field(M.code).getAttribute('aria-invalid')).toBe('true');

    server.use(
      getConfirmTotpMockHandler(async (info) => {
        await confirmed.record(info);
        return { recovery_codes: CODES };
      }),
    );
    await user.clear(field(M.code));
    await user.type(field(M.code), '654321');
    await user.click(button(M.confirmSubmit));
    await screen.findByRole('heading', { name: M.codesTitle });
    expect(confirmed.bodies).toEqual([
      { code: '654321', reauth: { password: PASSWORD }, phone_code: SMS },
    ]);
    expect(sent.bodies).toEqual([]);
  });

  it('kurulum düşmüşse başa döner: ileti odakta, sır ekranda değil; yeniden başlayınca ileti kalkar', async () => {
    const { user } = await setup(true);
    await fill(user);
    refuse('identity.mfa_not_enrolled', 409);
    await user.click(button(M.confirmSubmit));
    await waitFor(() => expect(button(M.enrollSubmit)).toBeTruthy());
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(E.mfa_not_enrolled);
    expect(document.activeElement).toBe(alert);
    expect(screen.queryByText(groupSecret(SECRET))).toBeNull();
    expect(field(PASSWORD_LABEL).value).toBe('');

    await user.type(field(PASSWORD_LABEL), PASSWORD);
    await user.click(button(M.enrollSubmit));
    await screen.findByRole('heading', { name: M.secretTitle });
    expect(screen.queryByText(E.mfa_not_enrolled)).toBeNull();
    expect(field(P.code).value).toBe('');
  });

  it('429: var olan metin, form bekletir, kodlar kalır', async () => {
    const { user } = await setup(true);
    await fill(user);
    refuse('rate_limited', 429, { 'Retry-After': '90' });
    await user.click(button(M.confirmSubmit));
    expect((await screen.findByRole('alert')).textContent).toContain(tr.errors.rate_limited);
    expect(button(M.confirmSubmit).getAttribute('aria-disabled')).toBe('true');
    expect(field(P.code).value).toBe(SMS);
    expect(field(M.code).value).toBe(APP);
  });

  it('sayfa eskiyse Go’nun cevabı alanı açar: odak orada, yazılanlar kalır', async () => {
    const { user } = await setup(false);
    await user.type(field(M.code), APP);
    await user.type(field(PASSWORD_LABEL), PASSWORD);
    refuse('identity.phone_code_required', 403);
    await user.click(button(M.confirmSubmit));
    await waitFor(() => expect(document.activeElement).toBe(field(P.code)));
    expect(field(M.code).value).toBe(APP);
    expect(field(PASSWORD_LABEL).value).toBe(PASSWORD);
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('kod artık gerekmiyorsa alan kalkar, onay kodsuz gider', async () => {
    const { user, confirmed } = await setup(true);
    server.use(
      problem('post', '/api/v1/me/phone/change-code', {
        code: 'identity.phone_code_not_required',
        status: 409,
      }),
    );
    await user.type(field(PASSWORD_LABEL), PASSWORD);
    await user.click(button(P.send));
    await screen.findByText(P.notRequired);
    expect(inputs()).toEqual(['reauth.password', 'code']);
    await user.type(field(M.code), APP);
    await user.click(button(M.confirmSubmit));
    await screen.findByRole('heading', { name: M.codesTitle });
    expect(confirmed.bodies).toEqual([{ code: APP, reauth: { password: PASSWORD } }]);
  });
});

describe('SMS adımı kapalıyken kurulum değişmez (WEB-224)', () => {
  it('alanlar, sıra ve istek aynı', async () => {
    const { user, sent, confirmed } = await setup(false);
    expect(inputs()).toEqual(['code', 'reauth.password']);
    expect(screen.queryByText(P.intro)).toBeNull();
    expect(screen.queryByRole('button', { name: P.send })).toBeNull();
    await user.type(field(M.code), APP);
    await user.type(field(PASSWORD_LABEL), PASSWORD);
    await user.click(button(M.confirmSubmit));
    await screen.findByRole('heading', { name: M.codesTitle });
    expect(confirmed.bodies).toEqual([{ code: APP, reauth: { password: PASSWORD } }]);
    expect(sent.bodies).toEqual([]);
  });

  it.each([
    ['identity.invalid_mfa_code', 422, E.invalid_mfa_code],
    ['identity.mfa_not_enrolled', 409, E.mfa_not_enrolled],
  ])('%s: ileti formda, adım ekranda kalır', async (code, status, text) => {
    const { user } = await setup(false);
    await user.type(field(M.code), APP);
    await user.type(field(PASSWORD_LABEL), PASSWORD);
    refuse(code, status);
    await user.click(button(M.confirmSubmit));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(tr.forms.summaryTitle + text);
    expect(screen.getByText(groupSecret(SECRET))).toBeTruthy();
  });
});

it('uygulama değiştirme numara kodu istemez (WEB-224)', async () => {
  server.use(
    getStartTotpChangeMockHandler({
      secret_base32: SECRET,
      otpauth_uri: 'otpauth://x',
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    }),
  );
  renderWithProviders(<MfaSection enabled smsMfaEnabled />);
  const user = userEvent.setup();
  await user.click(button(M.change.title));
  await user.type(field(PASSWORD_LABEL), PASSWORD);
  await user.type(field(M.change.oldCode), '654321');
  await user.click(button(M.change.start));
  await screen.findByRole('heading', { name: M.change.secretTitle });
  expect(inputs()).toEqual(['code', 'reauth.password']);
  expect(screen.queryByText(P.intro)).toBeNull();
});
