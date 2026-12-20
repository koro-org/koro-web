// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/components/ui/toast';
import { LOGIN_MAX_SENDS, RESEND_SECONDS } from '@/features/sms/resend';
import {
  getCompleteMfaLoginMockHandler,
  getCreateSessionMockHandler,
  getResendEmailVerificationMockHandler,
  getResendEmailVerificationResponseMock,
  getSendMfaLoginSmsMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { LoginForm, mfaModes } from './login-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const CHALLENGE = '6f1c2a4e-1b7d-4c2a-9e3f-0a1b2c3d4e5f';
const session = { user_id: '0190a000-0000-7000-8000-0000000000aa', mfa_required: false };

async function fillAndSubmit(
  email = 'deniz@ornek.test',
  password = 'dogru-parola',
  user = userEvent.setup(),
) {
  await user.type(screen.getByLabelText('E-posta'), email);
  await user.type(screen.getByLabelText('Parola'), password);
  await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
  return user;
}

beforeEach(() => navigationMock.router.replace.mockReset());

describe('LoginForm', () => {
  it('erişilebilir alanlar: etiket, otomatik doldurma, zorunlu', () => {
    renderWithProviders(<LoginForm next="/panel" />);
    const email = screen.getByLabelText('E-posta');
    expect(email.getAttribute('type')).toBe('email');
    expect(email.getAttribute('autocomplete')).toBe('username');
    expect(email.hasAttribute('required')).toBe(true);
    expect(screen.getByLabelText('Parola').getAttribute('autocomplete')).toBe('current-password');
    expect(screen.getByRole('button', { name: 'Giriş yap' }).closest('form')?.noValidate).toBe(
      true,
    );
  });

  it('boş gönderimde ilk hatalı alana odaklanır ve her ileti yalnız bir kez görünür', async () => {
    const calls = recorder();
    server.use(getCreateSessionMockHandler(async (info) => (await calls.record(info), session)));
    renderWithProviders(<LoginForm next="/panel" />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Giriş yap' }));

    expect(await screen.findByText('E-posta adresini yaz.')).toBeTruthy();
    expect(screen.getByText('Parolanı yaz.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    const email = screen.getByLabelText('E-posta');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    const describedBy = email.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)?.textContent).toBe('E-posta adresini yaz.');
    expect(document.activeElement).toBe(email);
    const user = userEvent.setup();
    await user.type(email, 'deniz@ornek.test');
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Parola'));
    expect(screen.queryByText('E-posta adresini yaz.')).toBeNull();
    expect(calls.bodies).toEqual([]);
  });

  it('yanlış bilgi: Go’nun tek iletisi form düzeyinde, alan işaretlenmez (hesap var/yok ipucu yok)', async () => {
    server.use(
      problem('post', '/api/v1/auth/sessions', {
        code: 'identity.invalid_credentials',
        status: 401,
      }),
    );
    renderWithProviders(<LoginForm next="/panel" />);
    await fillAndSubmit();
    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain('E-posta ya da parola yanlış.');
    expect(screen.getByLabelText('E-posta').hasAttribute('aria-invalid')).toBe(false);
    expect(screen.getByLabelText('Parola').hasAttribute('aria-invalid')).toBe(false);
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
  });

  it('her 401’in altında aynı doğrulama ipucu ve yazılan adrese yeniden gönderme; sonuç hesabı belli etmez (WEB-150)', async () => {
    const resends = recorder();
    server.use(
      problem('post', '/api/v1/auth/sessions', {
        code: 'identity.invalid_credentials',
        status: 401,
      }),
      getResendEmailVerificationMockHandler(
        async (info) => (await resends.record(info), getResendEmailVerificationResponseMock()),
      ),
    );
    renderWithProviders(
      <>
        <LoginForm next="/panel" title="Giriş yap" />
        <Toaster />
      </>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Giriş yap' })).toBeTruthy();
    const RESEND = { name: 'Doğrulama e-postasını yeniden gönder' };
    expect(screen.queryByRole('button', RESEND)).toBeNull();
    const user = await fillAndSubmit();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'E-posta ya da parola yanlış.',
    );
    expect(
      screen.getByText('E-postanı doğrulamadıysan gelen kutunu kontrol et.', { exact: true }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', RESEND));
    await waitFor(() => expect(resends.bodies).toEqual([{ email: 'deniz@ornek.test' }]));
    expect(
      (await screen.findAllByText(/^Bu adresle doğrulanmamış bir hesap varsa/)).length,
    ).toBeGreaterThan(0);
  });

  it('401 dışındaki hatada doğrulama ipucu yok', async () => {
    server.use(problem('post', '/api/v1/auth/sessions', { code: 'rate_limited', status: 429 }));
    renderWithProviders(<LoginForm next="/panel" />);
    await fillAndSubmit();
    await screen.findByRole('alert');
    expect(screen.queryByText(/E-postanı doğrulamadıysan/)).toBeNull();
  });

  it('başarıda yalnız güvenli `next` yoluna gider', async () => {
    const calls = recorder();
    server.use(getCreateSessionMockHandler(async (info) => (await calls.record(info), session)));
    renderWithProviders(<LoginForm next="/kulup/ayarlar?sekme=1" />);
    await fillAndSubmit();
    await waitFor(() =>
      expect(navigationMock.router.replace).toHaveBeenCalledWith('/kulup/ayarlar?sekme=1'),
    );
    expect(calls.bodies).toEqual([{ email: 'deniz@ornek.test', password: 'dogru-parola' }]);
  });

  it('dışarıyı gösteren `next` varsayılana düşer', async () => {
    server.use(getCreateSessionMockHandler(session));
    renderWithProviders(<LoginForm next="//evil.example" />);
    await fillAndSubmit();
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/panel'));
  });

  it('çift gönderim: istek sürerken ikinci gönderim yok sayılır', async () => {
    let count = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post('*/api/v1/auth/sessions', async () => {
        count += 1;
        await gate;
        return HttpResponse.json(session);
      }),
    );
    renderWithProviders(<LoginForm next="/panel" />);
    const user = await fillAndSubmit();
    const button = screen.getByRole('button', { name: 'Gönderiliyor…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    await user.keyboard('{Enter}');
    release();
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledTimes(1));
    expect(count).toBe(1);
  });

  describe('MFA', () => {
    const mfaSession = {
      mfa_required: true,
      challenge_id: CHALLENGE,
      expires_at: '2026-10-25T10:05:00Z',
    };

    it('parola adımı challenge döndürürse kod adımına geçer; challenge Go’nun verdiği gibi gider', async () => {
      const calls = recorder();
      server.use(
        getCreateSessionMockHandler(mfaSession),
        getCompleteMfaLoginMockHandler(async (info) => (await calls.record(info), session)),
      );
      renderWithProviders(<LoginForm next="/profil" />);
      const user = await fillAndSubmit();

      const heading = await screen.findByRole('heading', { name: 'Doğrulama kodu' });
      expect(document.activeElement).toBe(heading);
      expect(navigationMock.router.replace).not.toHaveBeenCalled();
      const code = screen.getByLabelText('Kod');
      expect(code.getAttribute('autocomplete')).toBe('one-time-code');
      expect(code.getAttribute('inputmode')).toBe('numeric');

      await user.type(code, '123456');
      await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
      await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/profil'));
      expect(calls.bodies).toEqual([{ challenge_id: CHALLENGE, totp_code: '123456' }]);
    });

    it('kurtarma kodu yalnız recovery_code olarak gider', async () => {
      const calls = recorder();
      server.use(
        getCreateSessionMockHandler(mfaSession),
        getCompleteMfaLoginMockHandler(async (info) => (await calls.record(info), session)),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.click(await screen.findByRole('button', { name: 'Kurtarma kodu kullan' }));
      await user.type(screen.getByLabelText('Kurtarma kodu'), 'abcd-efgh');
      await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
      await waitFor(() => expect(calls.bodies).toHaveLength(1));
      expect(calls.bodies[0]).toEqual({ challenge_id: CHALLENGE, recovery_code: 'abcd-efgh' });
    });

    it('yanlış kodda Go’nun iletisi gösterilir, baştan başlanabilir', async () => {
      server.use(
        getCreateSessionMockHandler(mfaSession),
        problem('post', '/api/v1/auth/sessions/mfa', {
          code: 'identity.mfa_login_failed',
          status: 401,
        }),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.type(await screen.findByLabelText('Kod'), '000000');
      await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Kod doğrulanamadı.');
      await user.click(screen.getByRole('button', { name: 'Baştan giriş yap' }));
      expect(screen.getByLabelText('Parola')).toBeTruthy();
      expect(navigationMock.router.replace).not.toHaveBeenCalled();
    });
  });
  describe('MFA: SMS (WEB-063)', () => {
    const PHONE_HINT = '***67';
    const smsSession = {
      mfa_required: true,
      challenge_id: CHALLENGE,
      expires_at: '2026-10-25T10:05:00Z',
      mfa_methods: ['sms' as const],
      phone_hint: PHONE_HINT,
    };
    const sent = { expires_at: '2026-10-25T10:04:00Z', phone_hint: PHONE_HINT };

    it('kod parola adımında gitmez; düğmeyle istenir, maskeli numara, one-time-code, sms_code olarak gider', async () => {
      const sends = recorder();
      const completes = recorder();
      server.use(
        getCreateSessionMockHandler(smsSession),
        getSendMfaLoginSmsMockHandler(async (info) => (await sends.record(info), sent)),
        getCompleteMfaLoginMockHandler(async (info) => (await completes.record(info), session)),
      );
      renderWithProviders(<LoginForm next="/profil" />);
      const user = await fillAndSubmit();

      const send = await screen.findByRole('button', {
        name: `Kodu ${PHONE_HINT} numarasına gönder`,
      });
      expect(sends.bodies).toEqual([]);
      // Yalnız challenge'ın yöntemleri: TOTP ve kurtarma kodu yok.
      expect(screen.queryByRole('button', { name: 'Kurtarma kodu kullan' })).toBeNull();
      expect(screen.queryByLabelText('Kod')).toBeNull();
      expect(screen.getByText(/uygulamasındaki kod ayrıca istenir/)).toBeTruthy();

      await user.click(send);
      const code = await screen.findByLabelText('SMS kodu');
      expect(code.getAttribute('autocomplete')).toBe('one-time-code');
      expect(code.getAttribute('inputmode')).toBe('numeric');
      const status = screen.getByRole('status');
      expect(status.textContent).toContain(PHONE_HINT);
      // Gönder düğmesi kalkınca odak sonuca geçer (gövdeye düşmez).
      expect(document.activeElement).toBe(status);

      await user.type(code, '123456');
      await user.click(screen.getByRole('button', { name: 'Kodu doğrula' }));
      await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith('/profil'));
      expect(sends.bodies).toEqual([{ challenge_id: CHALLENGE }]);
      expect(completes.bodies).toEqual([{ challenge_id: CHALLENGE, sms_code: '123456' }]);
      expect(window.location.href).not.toContain('123456');
    });

    it('yeniden gönderme: geri sayım sürerken istek yok; challenge başına en çok üç kod', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        let count = 0;
        server.use(
          getCreateSessionMockHandler(smsSession),
          getSendMfaLoginSmsMockHandler(() => {
            count += 1;
            return sent;
          }),
        );
        renderWithProviders(<LoginForm next="/panel" />);
        const user = await fillAndSubmit(
          undefined,
          undefined,
          userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
        );
        await user.click(
          await screen.findByRole('button', { name: `Kodu ${PHONE_HINT} numarasına gönder` }),
        );
        const resend = await screen.findByRole('button', { name: 'Kodu yeniden gönder' });
        expect(resend.getAttribute('aria-disabled')).toBe('true');
        expect(screen.getByText(`${RESEND_SECONDS} sn sonra yeniden isteyebilirsin.`)).toBeTruthy();
        await user.click(resend);
        expect(count).toBe(1);

        for (let n = 2; n <= LOGIN_MAX_SENDS; n += 1) {
          await act(() => vi.advanceTimersByTimeAsync(RESEND_SECONDS * 1000));
          const ready = screen.getByRole('button', { name: 'Kodu yeniden gönder' });
          expect(ready.getAttribute('aria-disabled')).toBeNull();
          await user.click(ready);
          await waitFor(() => expect(count).toBe(n));
        }
        expect(screen.queryByRole('button', { name: 'Kodu yeniden gönder' })).toBeNull();
        expect(screen.getByText(/en çok 3 kod gönderilebilir/)).toBeTruthy();
      } finally {
        vi.useRealTimers();
      }
    });

    it('429 + Retry-After: bekleme iletisi, düğme Go’nun süresi kadar bekler (WEB-067)', async () => {
      server.use(
        getCreateSessionMockHandler(smsSession),
        problem(
          'post',
          '/api/v1/auth/sessions/mfa/sms',
          { code: 'rate_limited', status: 429 },
          { headers: { 'Retry-After': '90' } },
        ),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      const send = await screen.findByRole('button', {
        name: `Kodu ${PHONE_HINT} numarasına gönder`,
      });
      await user.click(send);
      expect((await screen.findByRole('alert')).textContent).toContain('Çok fazla kod istendi');
      expect(send.getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByText('1 dk 30 sn sonra yeniden isteyebilirsin.')).toBeTruthy();
      expect(screen.queryByLabelText('SMS kodu')).toBeNull();
    });

    it('saatlere çıkan Retry-After (WEB-075): kalan süre saat + dakika', async () => {
      server.use(
        getCreateSessionMockHandler(smsSession),
        problem(
          'post',
          '/api/v1/auth/sessions/mfa/sms',
          { code: 'rate_limited', status: 429 },
          { headers: { 'Retry-After': '28799' } },
        ),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.click(
        await screen.findByRole('button', { name: `Kodu ${PHONE_HINT} numarasına gönder` }),
      );
      expect(await screen.findByText('8 sa sonra yeniden isteyebilirsin.')).toBeTruthy();
    });

    it('Retry-After’sız 429 (challenge’ın kod sınırı): bekleme yok, baştan giriş metni, düğme kalkar', async () => {
      server.use(
        getCreateSessionMockHandler(smsSession),
        problem('post', '/api/v1/auth/sessions/mfa/sms', { code: 'rate_limited', status: 429 }),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      await user.click(
        await screen.findByRole('button', { name: `Kodu ${PHONE_HINT} numarasına gönder` }),
      );
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Çok fazla kod istendi. Girişi baştan başlatın.',
      );
      expect(
        screen.queryByRole('button', { name: `Kodu ${PHONE_HINT} numarasına gönder` }),
      ).toBeNull();
      expect(screen.queryByText(/sonra yeniden isteyebilirsin/)).toBeNull();
    });

    it('SMS kapalıysa (503) Go’nun iletisi; düğme yeniden denenebilir', async () => {
      server.use(
        getCreateSessionMockHandler(smsSession),
        problem('post', '/api/v1/auth/sessions/mfa/sms', {
          code: 'identity.sms_unavailable',
          status: 503,
        }),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      const send = await screen.findByRole('button', {
        name: `Kodu ${PHONE_HINT} numarasına gönder`,
      });
      await user.click(send);
      expect((await screen.findByRole('alert')).textContent).toContain(
        'SMS gönderimi şu anda kullanılamıyor',
      );
      expect(send.getAttribute('aria-disabled')).toBeNull();
    });

    it('TOTP + SMS + kurtarma: önce uygulama kodu; SMS’e geçilir, gönderim durumu yöntem değişince korunur', async () => {
      let count = 0;
      server.use(
        getCreateSessionMockHandler({
          ...smsSession,
          mfa_methods: ['recovery_code', 'sms', 'totp'],
        }),
        getSendMfaLoginSmsMockHandler(() => {
          count += 1;
          return sent;
        }),
      );
      renderWithProviders(<LoginForm next="/panel" />);
      const user = await fillAndSubmit();
      expect(await screen.findByLabelText('Kod')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Kurtarma kodu kullan' })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Kodu SMS ile gönder' }));
      await user.click(
        screen.getByRole('button', { name: `Kodu ${PHONE_HINT} numarasına gönder` }),
      );
      expect(await screen.findByLabelText('SMS kodu')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Uygulamadaki kodu kullan' }));
      await user.click(screen.getByRole('button', { name: 'Kodu SMS ile gönder' }));
      // Yeniden istek yok: kod ekranı ve geri sayım yerinde.
      expect(screen.getByLabelText('SMS kodu')).toBeTruthy();
      expect(
        screen.getByRole('button', { name: 'Kodu yeniden gönder' }).getAttribute('aria-disabled'),
      ).toBe('true');
      expect(count).toBe(1);
    });

    it('mfaModes: ekran sırası, eski yanıt ve bilinmeyen yöntem', () => {
      expect(mfaModes(undefined)).toEqual(['totp', 'recovery']);
      expect(mfaModes([])).toEqual(['totp', 'recovery']);
      expect(mfaModes(['sms'])).toEqual(['sms']);
      expect(mfaModes(['recovery_code', 'sms', 'totp'])).toEqual(['totp', 'sms', 'recovery']);
      expect(mfaModes(['passkey'])).toEqual(['totp', 'recovery']);
    });
  });
});
