// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFormatter, createTranslator } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getListCurrentNoticesMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import {
  getConfirmEmailMockHandler,
  getConfirmPasswordResetMockHandler,
  getCreateSessionMockHandler,
  getRegisterAccountMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import tr from '@/messages/tr.json';
import { allNotices } from '@/test/fixtures/notices';
import { EVENT_ID } from '@/test/fixtures/public';
import { server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { rememberRegistration, takeRegistrationPath } from '../pending-registration';
import { EmailVerification } from './email-verification';
import { PasswordReset } from './password-reset';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));
vi.mock('@/features/events/data', () => ({
  loadEvent: async (eventId: string) =>
    eventId === EVENT_ID
      ? {
          eventId,
          slug: 'go-atolyesi',
          title: 'Go atölyesi',
          startsAt: '2027-03-10T15:00:00Z',
          timeZone: 'Europe/Istanbul',
        }
      : null,
}));

const { default: Signup } = await import('@/app/[locale]/(auth)/kayit/page');
const { default: Login } = await import('@/app/[locale]/(auth)/giris/page');
const { default: Reset } = await import('@/app/[locale]/(auth)/sifre-sifirla/page');
const SIGNUP_NEXT = `/etkinlikler/${EVENT_ID}-go-atolyesi#kayit`;
const TOKEN = 'Zm9vYmFyYmF6cXV4LWJhcl9iYXo';
const props = (next?: string) => ({
  params: Promise.resolve({ locale: 'tr' }),
  searchParams: Promise.resolve({ next }),
});

afterEach(() => {
  rememberRegistration();
  window.history.replaceState(null, '', '/');
  navigationMock.router.replace.mockReset();
});

describe('Etkinlik kaydından hesap açılışı', () => {
  it('hesap → bağlantıdan yeni doğrulama ekranı → giriş → güncel adresle aynı etkinliğin formu', async () => {
    server.use(
      getListCurrentNoticesMockHandler({ items: allNotices }),
      getRegisterAccountMockHandler({}),
      getConfirmEmailMockHandler(),
      getCreateSessionMockHandler({
        user_id: '0192f0a4-2222-7000-8000-000000000002',
        mfa_required: false,
      }),
    );
    const user = userEvent.setup();
    const signup = renderWithProviders(await Signup(props(SIGNUP_NEXT)));
    expect(screen.getByText('Go atölyesi için hesap oluştur')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Değiştir' })).toBeNull();
    await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.test');
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.type(await screen.findByLabelText('Ad'), 'Deniz');
    expect(screen.getByText(/bu tarayıcıda 30 dakika/)).toBeTruthy();
    await user.type(screen.getByLabelText('Soyad'), 'Örnek');
    await user.type(screen.getByLabelText('Doğum tarihin'), '2005-03-01');
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Hesap oluştur' }));
    await screen.findByRole('heading', { name: 'E-postanı kontrol et.' });
    expect(screen.getByText(/bu tarayıcıda 30 dakika/)).toBeTruthy();
    signup.unmount();

    window.history.replaceState(null, '', `/en/dogrula/#token=${TOKEN}`);
    const verify = renderWithProviders(<EmailVerification />, { locale: 'en' });
    await user.click(await screen.findByRole('button', { name: 'Verify my email' }));
    const link = await screen.findByRole('link', { name: 'Sign in and return to the event' });
    const url = new URL((link as HTMLAnchorElement).href);
    expect(url.searchParams.get('next')).toBe(`/etkinlikler/${EVENT_ID}#kayit`);
    expect(window.location.hash).toBe('');
    expect(takeRegistrationPath()).toBeUndefined();
    verify.unmount();

    renderWithProviders(await Login(props(url.searchParams.get('next')!)));
    expect(screen.getByText('Go atölyesi için giriş yap')).toBeTruthy();
    await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.test');
    await user.type(screen.getByLabelText('Parola'), 'uzun-ve-ozel-bir-parola');
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
    await waitFor(() => expect(navigationMock.router.replace).toHaveBeenCalledWith(SIGNUP_NEXT));
  });

  it('yeniden hesap açılışında parola belirleme bağlantısı da hedefi taşır', async () => {
    server.use(getConfirmPasswordResetMockHandler());
    rememberRegistration(EVENT_ID);
    window.history.replaceState(null, '', `/sifre-sifirla#token=${TOKEN}`);
    renderWithProviders(<PasswordReset />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Yeni parola', { exact: true }), 'uzun-parola-1');
    await user.type(screen.getByLabelText('Yeni parola, tekrar'), 'uzun-parola-1');
    await user.click(screen.getByRole('button', { name: 'Parolayı kaydet' }));
    const link = await screen.findByRole('link', { name: 'Giriş yap ve etkinliğe dön' });
    expect(link.getAttribute('href')).toBe(`/giris?next=%2Fetkinlikler%2F${EVENT_ID}%23kayit`);
  });

  it.each([undefined, '//dis.test/yol#kayit', 'https://dis.test/'])(
    'hedefsiz veya dış bağlantılı girişte bekleyen etkinlik kullanılmaz: %s',
    async (next) => {
      rememberRegistration(EVENT_ID);
      const login = await Login(props(next));
      expect(login.props.next).toBe('/panel');
    },
  );

  it.each(['/sirket/yeni', SIGNUP_NEXT])(
    'parola kurtarma ve giriş bağlantıları hedefi korur (%s)',
    async (next) => {
      const login = renderWithProviders(await Login(props(next)));
      const recovery = screen.getByRole('link', { name: 'Parolanı mı unuttun?' });
      const signup = screen.getByRole('link', { name: 'Hesap oluştur' });
      expect(recovery.getAttribute('href')).toBe(`/sifre-sifirla?next=${encodeURIComponent(next)}`);
      expect(signup.getAttribute('href')).toBe(`/kayit?next=${encodeURIComponent(next)}`);
      login.unmount();
      renderWithProviders(await Reset(props(next)));
      const back = await screen.findByRole('link', { name: 'Giriş sayfasına dön' });
      expect(back.getAttribute('href')).toBe(`/giris?next=${encodeURIComponent(next)}`);
    },
  );

  it('dış adrese sıfırlama dönüşü oluşturmaz', async () => {
    renderWithProviders(await Reset(props('//dis.test/')));
    const back = await screen.findByRole('link', { name: 'Giriş sayfasına dön' });
    expect(back.getAttribute('href')).toBe('/giris');
  });

  it('dil öneki ve sondaki / tanınır, aynı sayfadan gelen takip veya yabancı önek form açmaz', async () => {
    const register = await Signup(props(`/en/etkinlikler/${EVENT_ID}/#kayit`));
    expect(register.props.registrationEventId).toBe(EVENT_ID);
    const follow = await Signup(props(`/etkinlikler/${EVENT_ID}-go-atolyesi`));
    expect(follow.props.registrationEventId).toBeUndefined();
    const other = await Signup(props(`/baska${SIGNUP_NEXT}`));
    expect(other.props.registrationEventId).toBeUndefined();
  });
});
