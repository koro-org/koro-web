// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { getAdminGetStudentProfileMockHandler } from '@/lib/api/generated/endpoints/students/students.msw';
import { getAdminQueryUsersMockHandler } from '@/lib/api/generated/endpoints/identity/identity.msw';
import type {
  AccountActionDTO,
  AdminStudentViewDTO,
  AdminUserDTO,
} from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { UserAccountActions } from './user-actions';
import { UserRecords } from './user-records';
import { UserSearch } from './user-search';
import { UserSummary } from './user-summary';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';

const user = (over: Partial<AdminUserDTO> = {}): AdminUserDTO => ({
  user_id: OTHER,
  email: 'ada@example.com',
  first_name: 'Ada',
  last_name: 'Yılmaz',
  status: 'active',
  created_at: '2026-01-10T10:00:00Z',
  locale: 'tr-TR',
  mfa_enabled: true,
  sms_mfa_enabled: false,
  memberships: [],
  platform_roles: [],
  pending_actions: [],
  student: { status: 'none' },
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('UserSearch', () => {
  it('arama yalnız düğmeyle; ölçüt POST gövdesinde, adres çubuğunda ve istek dizgisinde değil', async () => {
    const urls: string[] = [];
    const bodies: unknown[] = [];
    server.use(
      getAdminQueryUsersMockHandler(async ({ request }) => {
        urls.push(request.url);
        bodies.push(await request.json());
        return {
          items: [
            {
              user_id: OTHER,
              email: 'ada@example.com',
              first_name: 'Ada',
              last_name: 'Yılmaz',
              status: 'active',
              mfa_enabled: false,
              sms_mfa_enabled: false,
              signup_persona: 'company',
              created_at: '2026-01-10T10:00:00Z',
            },
          ],
        };
      }),
    );
    renderWithProviders(<UserSearch />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('E-posta adresi ya da ad'), 'ada@example.com');
    expect(urls).toEqual([]);
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    const link = await screen.findByRole('link', { name: 'Ada Yılmaz' });
    expect(link.getAttribute('href')).toBe(`/admin/kullanicilar/${OTHER}`);
    expect(new URL(urls[0]!).search).toBe('');
    expect(bodies[0]).toEqual({ q: 'ada@example.com', limit: 25 });
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    // BE-190: satırda kayıt türü; platform rolü süzgeci ipucu yoksa yok.
    expect(screen.getByText(/kayıt türü: Şirket/)).toBeTruthy();
    expect(screen.queryByLabelText('Platform rolü')).toBeNull();
  });

  it('kayıt türü ve (platform yöneticisine) platform rolü süzgeci gövdeye girer', async () => {
    const bodies: unknown[] = [];
    server.use(
      getAdminQueryUsersMockHandler(async ({ request }) => {
        bodies.push(await request.json());
        return { items: [] };
      }),
    );
    renderWithProviders(<UserSearch showPlatformRole />);
    const u = userEvent.setup();
    await u.selectOptions(screen.getByLabelText('Kayıt türü'), 'platform');
    await u.selectOptions(screen.getByLabelText('Platform rolü'), 'support');
    await u.click(screen.getByRole('button', { name: 'Ara' }));
    await screen.findByText('Bu ölçütlere uyan hesap yok.');
    expect(bodies[0]).toEqual({ signup_persona: 'platform', platform_role: 'support', limit: 25 });
  });
});

describe('UserAccountActions', () => {
  it('kendi hesabında işlem düğmesi yok', () => {
    renderWithProviders(
      <UserAccountActions
        user={user({ user_id: ME })}
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
      />,
    );
    expect(screen.getByText('Bu işlemleri kendi hesabında yapamazsın.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('ayrıcalıklı hesapta askıya alma dört göz isteği açar: düğme gizlenir, kimin beklediği yazılır', async () => {
    const bodies = recorder();
    server.use(
      http.post('*/api/v1/admin/users/:userId/suspend', async (info) => {
        await bodies.record(info);
        return HttpResponse.json(
          {
            ...user({ platform_roles: ['finance_admin'] }),
            pending_action: {
              request_id: '0190a000-0000-7000-8000-0000000000q1',
              action: 'suspend',
              status: 'pending',
              requested_by: ME,
              requested_at: '2026-10-26T08:00:00Z',
              expires_at: '2026-10-27T08:00:00Z',
              user_id: OTHER,
              reason: 'Hesap ele geçirilmiş olabilir',
            },
          },
          { status: 202 },
        );
      }),
    );
    renderWithProviders(
      <UserAccountActions
        user={user({ platform_roles: ['finance_admin'] })}
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
      />,
    );
    expect(screen.getByText(/ikinci onay gerekir/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Askıya alma talebi oluştur' }));
    await u.type(screen.getByLabelText('Gerekçe'), 'Hesap ele geçirilmiş olabilir');
    await u.click(screen.getByRole('button', { name: 'Askıya alma talebi oluştur' }));
    expect(await screen.findByText(/Askıya alma talebin/)).toBeTruthy();
    expect(bodies.bodies).toEqual([{ reason: 'Hesap ele geçirilmiş olabilir' }]);
    expect(screen.queryByRole('button', { name: 'Askıya alma talebi oluştur' })).toBeNull();
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('sayfa açılışında açık istekler: kendi isteğinin düğmesi yok, başkasınınki onaylanabilir', () => {
    const pending = (over: Partial<AccountActionDTO>): AccountActionDTO => ({
      request_id: '0190a000-0000-7000-8000-0000000000q1',
      action: 'suspend',
      status: 'pending',
      requested_by: ME,
      requested_at: '2026-10-26T08:00:00Z',
      expires_at: '2026-10-27T08:00:00Z',
      user_id: OTHER,
      reason: 'Hesap ele geçirilmiş olabilir',
      ...over,
    });
    renderWithProviders(
      <UserAccountActions
        user={user({
          platform_roles: ['finance_admin'],
          pending_actions: [
            pending({}),
            pending({
              request_id: '0190a000-0000-7000-8000-0000000000q2',
              action: 'revoke_sessions',
              requested_by: '0190a000-0000-7000-8000-0000000000a7',
              reason: 'Şüpheli oturumlar görüldü',
            }),
          ],
        })}
        me={ME}
        roles={['platform_admin']}
        reauth="totp"
      />,
    );
    expect(screen.getByText(/Askıya alma talebin/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Askıya alma talebi oluştur' })).toBeNull();
    expect(screen.getByText(/Oturumları kapatma talebi/)).toBeTruthy();
    expect(screen.getByText('Şüpheli oturumlar görüldü')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'başka bir kullanıcı' }).getAttribute('href')).toBe(
      '/admin/kullanicilar/0190a000-0000-7000-8000-0000000000a7',
    );
    expect(screen.getByRole('button', { name: 'Oturumları kapatmayı onayla' })).toBeTruthy();
  });

  it('destek rolü yalnız oturumları kapatır; 204 → yapıldı, sayfa yenilenir', async () => {
    server.use(
      http.post(
        '*/api/v1/admin/users/:userId/sessions/revoke',
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    renderWithProviders(
      <UserAccountActions user={user()} me={ME} roles={['support']} reauth="totp" />,
    );
    expect(screen.queryByRole('button', { name: 'Hesabı askıya al' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'İki adımlı doğrulamayı sıfırla' })).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Bütün oturumlarını kapat' }));
    await u.type(screen.getByLabelText('Gerekçe'), 'Kullanıcı istedi');
    await u.click(screen.getByRole('button', { name: 'Bütün oturumlarını kapat' }));
    expect(await screen.findByText('Bütün oturumlar kapatıldı.')).toBeTruthy();
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('MFA sıfırlama açık onay kapısının ve yeniden doğrulamanın arkasında', async () => {
    const bodies = recorder();
    server.use(
      http.post('*/api/v1/admin/users/:userId/mfa/reset', async (info) => {
        await bodies.record(info);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(
      <UserAccountActions user={user()} me={ME} roles={['platform_admin']} reauth="totp" />,
    );
    const section = screen.getByRole('heading', {
      name: 'İki adımlı doğrulamayı sıfırla',
    }).parentElement!;
    expect(within(section).queryByLabelText('Doğrulama kodu')).toBeNull();
    const u = userEvent.setup();
    await u.click(within(section).getByLabelText('Anladım, sıfırlamak istiyorum'));
    await u.type(within(section).getByLabelText('Gerekçe'), 'Telefonunu kaybetti');
    await u.type(within(section).getByLabelText('Doğrulama kodu'), '123456');
    await u.click(within(section).getByRole('button', { name: 'İki adımlı doğrulamayı sıfırla' }));
    await vi.waitFor(() => expect(bodies.bodies).toHaveLength(1));
    expect(bodies.bodies[0]).toEqual({
      reason: 'Telefonunu kaybetti',
      reauth: { totp_code: '123456' },
    });
  });
});

describe('ikinci adım: uygulama ve SMS (WEB-221)', () => {
  const t = tr.admin.users;
  it.each([
    [true, false, t.detail.mfaApp],
    [false, true, t.detail.mfaSms],
    [true, true, t.detail.mfaBoth],
    [false, false, t.detail.mfaOff],
  ])('uygulama %s, SMS %s: özet "%s", sıfırlama yalnız biri açıkken', (app, sms, text) => {
    const target = user({ mfa_enabled: app, sms_mfa_enabled: sms });
    renderWithProviders(
      <>
        <UserSummary user={target} />
        <UserAccountActions user={target} me={ME} roles={['platform_admin']} reauth="totp" />
      </>,
    );
    expect(screen.getByText(t.detail.mfa).nextElementSibling?.textContent).toBe(text);
    const reset = screen.queryByRole('heading', { name: t.actions.resetMfa });
    expect(reset !== null).toBe(app || sms);
  });
});

describe('arama satırında ikinci adım (WEB-228)', () => {
  const t = tr.admin.users;
  it.each([
    [{ mfa_enabled: true, sms_mfa_enabled: false }, t.detail.mfaApp],
    [{ mfa_enabled: false, sms_mfa_enabled: true }, t.detail.mfaSms],
    [{ mfa_enabled: true, sms_mfa_enabled: true }, t.detail.mfaBoth],
    [{ mfa_enabled: false, sms_mfa_enabled: false }, t.detail.mfaOff],
    // SMS alanını göndermeyen sürüm.
    [{ mfa_enabled: true }, t.detail.mfaApp],
    [{ mfa_enabled: false }, t.detail.mfaOff],
  ])('%o: özetteki metin "%s"', async (steps, text) => {
    server.use(
      http.post('*/api/v1/admin/users/search', () =>
        HttpResponse.json({
          items: [
            {
              user_id: OTHER,
              first_name: 'Ada',
              last_name: 'Yılmaz',
              status: 'active',
              signup_persona: 'student',
              created_at: '2026-01-10T10:00:00Z',
              ...steps,
            },
          ],
        }),
      ),
    );
    renderWithProviders(<UserSearch />);
    await userEvent.setup().click(screen.getByRole('button', { name: t.search.submit }));
    const row = (await screen.findByRole('link', { name: 'Ada Yılmaz' })).closest('p')!;
    expect(row.textContent).toContain(` · iki adımlı doğrulama (${text}) · `);
  });
});

describe('UserRecords (break-glass)', () => {
  const profile: AdminStudentViewDTO = {
    user_id: OTHER,
    email: 'ada@example.com',
    first_name: 'Ada',
    last_name: 'Yılmaz',
    status: 'active',
    created_at: '2026-01-10T10:00:00Z',
    locale: 'tr-TR',
    mfa_enabled: false,
    memberships: [],
    platform_roles: [],
    privacy: {
      discoverable: true,
      show_contact_on_grant: false,
      show_clubs_on_grant: false,
      activity_ranking_choice: 'default',
      recommendation_choice: 'default',
    },
    profile: {
      headline: 'Bilgisayar mühendisliği öğrencisi',
      skills: [],
      languages: [],
      experiences: [],
    },
    student: {
      status: 'verified',
      university: { university_id: 'u1', name: 'Örnek Üniversitesi' },
    },
  };

  it('açıklama role göre: destek gerekçesini öğrenci görür, veri koruma sorumlusu başvuru kimliği girer (WEB-182)', () => {
    const { unmount } = renderWithProviders(<UserRecords userId={OTHER} roles={['support']} />);
    expect(screen.getByText(tr.admin.users.records.profile.intro)).toBeTruthy();
    expect(screen.queryByText(tr.admin.users.records.profile.introDpo)).toBeNull();
    unmount();
    renderWithProviders(<UserRecords userId={OTHER} roles={['dpo']} />);
    expect(screen.getByText(tr.admin.users.records.profile.introDpo)).toBeTruthy();
    expect(screen.getByText(tr.admin.users.records.consents.introDpo)).toBeTruthy();
  });

  it('gerekçesiz okuma yok; gerekçe UTF-8 (RFC 8187) başlıkta gider, sonuç yalnız bellekte', async () => {
    const seen: Request[] = [];
    server.use(
      getAdminGetStudentProfileMockHandler(({ request }) => {
        seen.push(request);
        return profile;
      }),
    );
    renderWithProviders(<UserRecords userId={OTHER} roles={['support']} />);
    const section = screen.getByRole('region', { name: 'Öğrenci profili (gerekçeli erişim)' });
    const u = userEvent.setup();
    await u.click(within(section).getByRole('button', { name: 'Profili göster' }));
    expect(await within(section).findByRole('alert')).toBeTruthy();
    expect(seen).toHaveLength(0);
    await u.type(within(section).getByLabelText('Erişim gerekçesi'), 'Şifre sıfırlama şikâyeti');
    await u.type(within(section).getByLabelText('Destek kaydı numarası'), 'DST-42');
    await u.click(within(section).getByRole('button', { name: 'Profili göster' }));
    expect(await within(section).findByText('Bilgisayar mühendisliği öğrencisi')).toBeTruthy();
    expect(seen[0]!.headers.get('X-Koro-Access-Reason')).toBe(
      `UTF-8''${encodeURIComponent('Şifre sıfırlama şikâyeti')}`,
    );
    expect(seen[0]!.headers.get('X-Koro-Ticket-Ref')).toBe('DST-42');
    expect(window.location.search).toBe('');
  });

  it('rol ipucu: destek rıza ve teslim kayıtlarını gerekçeyle, pad rıza kaydını görmez', () => {
    renderWithProviders(<UserRecords userId={OTHER} roles={['platform_admin']} />);
    expect(screen.queryByRole('region', { name: 'Rıza kayıtları' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Bildirim gönderim kayıtları' })).toBeTruthy();
  });
});
