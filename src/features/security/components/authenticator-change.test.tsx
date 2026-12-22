// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmTotpChangeMockHandler,
  getStartTotpChangeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import tr from '@/messages/tr.json';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { groupSecret } from './authenticator-step';
import { MfaSection } from './mfa-section';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.security.mfa.change;
const M = tr.security.mfa;
const E = tr.errors.identity;
const PASSWORD_LABEL = tr.security.reauth.password;
const START = '/api/v1/me/mfa/totp/change';
const CONFIRM = '/api/v1/me/mfa/totp/change/confirm';
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const CODES = Array.from({ length: 10 }, (_, i) => `kod${i}-kod${i}`);
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const RECOVERY = 'aaaa-bbbb';

const change = (lifetime = 15 * 60_000) => ({
  secret_base32: SECRET,
  otpauth_uri: `otpauth://totp/Koro:x?secret=${SECRET}`,
  expires_at: new Date(Date.now() + lifetime).toISOString(),
});

beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const secretShown = () => document.body.innerHTML.includes(groupSecret(SECRET));

/** Bölümü açar, kanıtı yazar ve "Devam et" der. */
async function start(recovery = false) {
  const view = renderWithProviders(<MfaSection enabled />);
  const user = userEvent.setup();
  await user.click(button(T.title));
  if (recovery) await user.click(button(T.useRecovery));
  await user.type(field(PASSWORD_LABEL), PASSWORD);
  await user.type(field(recovery ? T.recoveryCode : T.oldCode), recovery ? RECOVERY : '654321');
  await user.click(button(T.start));
  return { user, ...view };
}

async function confirm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText(T.newCode), '123456');
  await user.type(field(PASSWORD_LABEL), PASSWORD);
  await user.click(button(T.confirm));
}

describe('uygulamayı değiştir (WEB-221)', () => {
  it('eski uygulamanın koduyla: kanıt → QR → yeni kod ve parola → kurtarma kodları; hiçbir yerde iz kalmaz', async () => {
    const started = recorder();
    const confirmed = recorder();
    server.use(
      getStartTotpChangeMockHandler(async (info) => {
        await started.record(info);
        return change();
      }),
      getConfirmTotpChangeMockHandler(async (info) => {
        await confirmed.record(info);
        return { recovery_codes: CODES };
      }),
    );
    const { user, client } = await start();

    const secretTitle = await screen.findByRole('heading', { name: T.secretTitle });
    expect(document.activeElement).toBe(secretTitle);
    expect(started.bodies).toEqual([{ reauth: { password: PASSWORD, totp_code: '654321' } }]);
    expect(secretShown()).toBe(true);
    expect(screen.getByRole('img', { name: M.qrLabel }).tagName.toLowerCase()).toBe('svg');
    expect(document.body.innerHTML).not.toContain('otpauth');
    expect(screen.getByText(T.oldStays)).toBeTruthy();
    expect(document.querySelector('time')?.textContent).toMatch(/^\d{2}[.:]\d{2}$/);
    // Parola iki adım arasında tutulmaz; öteki işlemler bu sırada yok.
    expect(field(PASSWORD_LABEL).value).toBe('');
    expect(screen.queryByRole('button', { name: M.regenerateSubmit })).toBeNull();
    expect(screen.queryByRole('button', { name: M.disableSubmit })).toBeNull();

    await confirm(user);
    const codesTitle = await screen.findByRole('heading', { name: M.codesTitle });
    expect(document.activeElement).toBe(codesTitle);
    expect(confirmed.bodies).toEqual([{ code: '123456', reauth: { password: PASSWORD } }]);
    expect(screen.getByText(T.done).textContent).toContain('Diğer cihazlardaki oturumların');
    for (const code of CODES) expect(screen.getByText(code)).toBeTruthy();
    expect(secretShown()).toBe(false);
    // Yanıt TanStack önbelleğine girmez.
    expect(client.getMutationCache().getAll()).toEqual([]);
    expect(client.getQueryCache().getAll()).toEqual([]);

    await user.click(button(M.codesDone));
    expect(document.body.innerHTML).not.toContain(CODES[0]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: M.title }));
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
    expect(button(T.title)).toBeTruthy();
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
    expect(window.location.href).not.toContain(SECRET);
  });

  it('kurtarma koduyla: harcanacağı önceden yazar, odak yeni alanda, gövdede yalnız kurtarma kodu', async () => {
    const started = recorder();
    server.use(
      getStartTotpChangeMockHandler(async (info) => {
        await started.record(info);
        return change();
      }),
    );
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    await user.click(button(T.title));
    await user.type(field(PASSWORD_LABEL), PASSWORD);
    await user.type(field(T.oldCode), '12');
    await user.click(button(T.useRecovery));
    const code = field(T.recoveryCode);
    expect(document.activeElement).toBe(code);
    expect(document.getElementById(code.getAttribute('aria-describedby')!)?.textContent).toBe(
      T.recoveryCodeHint,
    );
    // Parola kalır, yarım kalan uygulama kodu gitmez.
    expect(field(PASSWORD_LABEL).value).toBe(PASSWORD);
    await user.type(code, RECOVERY);
    await user.click(button(T.start));
    await screen.findByRole('heading', { name: T.secretTitle });
    expect(started.bodies).toEqual([{ reauth: { password: PASSWORD, recovery_code: RECOVERY } }]);
  });

  it('eksik kanıt gönderilmez', async () => {
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    await user.click(button(T.title));
    await user.click(button(T.start));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(PASSWORD_LABEL);
    expect(alert.textContent).toContain(T.oldCode);
  });
});

describe('başlatma reddi', () => {
  it.each([false, true])(
    '403: hangi parçanın yanlış olduğu yazmaz (kurtarma kodu: %s)',
    async (r) => {
      server.use(problem('post', START, { code: 'identity.reauth_failed', status: 403 }));
      await start(r);
      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain(T.refused);
      expect(document.querySelector('[aria-invalid]')).toBeNull();
      expect(secretShown()).toBe(false);
    },
  );

  it('429: kalan süre yazar, düğme bekler', async () => {
    server.use(
      problem(
        'post',
        START,
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '90' } },
      ),
    );
    await start();
    expect((await screen.findByRole('alert')).textContent).toContain('1 dk 30 sn');
    expect(button(T.start).getAttribute('aria-disabled')).toBe('true');
  });

  it('503: bugünkü metin, form yerinde', async () => {
    server.use(problem('post', START, { code: 'identity.mfa_unavailable', status: 503 }));
    await start();
    expect((await screen.findByRole('alert')).textContent).toContain(E.mfa_unavailable);
    expect(field(PASSWORD_LABEL).value).toBe(PASSWORD);
  });

  it('409 mfa_not_enabled: sayfa verisi yenilenir', async () => {
    server.use(problem('post', START, { code: 'identity.mfa_not_enabled', status: 409 }));
    await start();
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
  });
});

describe('onay reddi', () => {
  it('422: aynı QR ekranda, yeniden denenebilir', async () => {
    let starts = 0;
    server.use(
      getStartTotpChangeMockHandler(() => {
        starts += 1;
        return change();
      }),
      problem('post', CONFIRM, { code: 'identity.invalid_mfa_code', status: 422 }),
    );
    const { user } = await start();
    await confirm(user);
    expect((await screen.findByRole('alert')).textContent).toContain(E.invalid_mfa_code);
    expect(secretShown()).toBe(true);

    server.use(getConfirmTotpChangeMockHandler({ recovery_codes: CODES }));
    await user.click(button(T.confirm));
    await screen.findByRole('heading', { name: M.codesTitle });
    expect(starts).toBe(1);
  });

  it.each([
    [403, 'identity.reauth_failed', E.reauth_failed],
    [503, 'identity.mfa_unavailable', E.mfa_unavailable],
  ])('%s %s: sır ekranda kalır', async (status, code, text) => {
    server.use(getStartTotpChangeMockHandler(change()), problem('post', CONFIRM, { code, status }));
    const { user } = await start();
    await confirm(user);
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(secretShown()).toBe(true);
  });

  it.each([false, true])('409 mfa_not_enrolled: baştan (kurtarma kodu: %s)', async (recovery) => {
    server.use(
      getStartTotpChangeMockHandler(change()),
      problem('post', CONFIRM, { code: 'identity.mfa_not_enrolled', status: 409 }),
    );
    const { user } = await start(recovery);
    await confirm(user);
    const alert = await screen.findByRole('alert');
    expect(document.activeElement).toBe(alert);
    expect(alert.textContent).toContain(T.restarted);
    expect(alert.textContent!.includes(T.spentRestart)).toBe(recovery);
    expect(secretShown()).toBe(false);
    // Kanıt baştan: alanlar boş, öteki işlemler geri geldi.
    expect(field(PASSWORD_LABEL).value).toBe('');
    expect(field(recovery ? T.recoveryCode : T.oldCode).value).toBe('');
    expect(button(M.regenerateSubmit)).toBeTruthy();
    // Yöntem değişince not aynı kalır: harcanan önceki kod.
    await user.click(button(recovery ? T.useApp : T.useRecovery));
    expect(screen.getByRole('alert').textContent!.includes(T.spentRestart)).toBe(recovery);
  });
});

describe('süre', () => {
  it('ekranda dolar: baştan başlatılır', async () => {
    server.use(getStartTotpChangeMockHandler(change(400)));
    await start(true);
    await screen.findByRole('heading', { name: T.secretTitle });
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 });
    expect(alert.textContent).toContain(T.restarted);
    expect(alert.textContent).toContain(T.spentRestart);
    expect(secretShown()).toBe(false);
  });

  it('cihazın saati ileriyse Go’nun saatine uyulur', async () => {
    const now = Date.now();
    server.use(
      http.post(`*${START}`, () =>
        HttpResponse.json(
          { ...change(), expires_at: new Date(now - 45 * 60_000).toISOString() },
          { headers: { Date: new Date(now - 60 * 60_000).toUTCString() } },
        ),
      ),
    );
    await start();
    await screen.findByRole('heading', { name: T.secretTitle });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(secretShown()).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('onay yoldayken dolar: Go onayladıysa kurtarma kodları gösterilir', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    server.use(
      getStartTotpChangeMockHandler(() => change(1500)),
      getConfirmTotpChangeMockHandler(async () => {
        await held;
        return { recovery_codes: CODES };
      }),
    );
    const { user } = await start();
    await confirm(user);
    await act(() => new Promise((resolve) => setTimeout(resolve, 1700)));
    expect(screen.queryByText(T.restarted)).toBeNull();
    release();
    expect(await screen.findByText(CODES[0]!)).toBeTruthy();
  });
});

describe('yarıda bırakma', () => {
  it.each([false, true])(
    'Vazgeç: eskisinin çalıştığı yazar (kurtarma kodu: %s)',
    async (recovery) => {
      server.use(getStartTotpChangeMockHandler(change()));
      const { user } = await start(recovery);
      await user.click(
        await screen.findByRole('heading', { name: T.secretTitle }).then(() => button(T.cancel)),
      );
      expect(secretShown()).toBe(false);
      expect(document.activeElement).toBe(button(T.title));
      const status = screen.getByRole('status');
      expect(status.textContent).toContain(T.cancelled);
      expect(status.textContent!.includes(T.spent)).toBe(recovery);
      expect(button(M.disableSubmit)).toBeTruthy();
    },
  );

  it('kanıt adımında Vazgeç: bir şey başlamadı, not yok', async () => {
    renderWithProviders(<MfaSection enabled />);
    const user = userEvent.setup();
    await user.click(button(T.title));
    expect(screen.getByText(T.oldStays)).toBeTruthy();
    await user.click(button(T.cancel));
    expect(document.activeElement).toBe(button(T.title));
    expect(screen.getByRole('status').textContent).toBe('');
  });
});

it('uygulama kapalıyken "Uygulamayı değiştir" yok', () => {
  renderWithProviders(<MfaSection enabled={false} />);
  expect(screen.queryByRole('button', { name: T.title })).toBeNull();
});
