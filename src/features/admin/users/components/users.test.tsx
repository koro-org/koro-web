// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAdminGetStudentProfileMockHandler } from '@/lib/api/generated/endpoints/students/students.msw';
import {
  getAdminRevokeUserSessionsMockHandler,
  getAdminSearchUsersMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { AdminStudentViewDTO, AdminUserDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { UserAccountActions } from './user-actions';
import { UserRecords } from './user-records';
import { UserSearch } from './user-search';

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
  memberships: [],
  platform_roles: [],
  student: { status: 'none' },
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  navigationMock.router.push.mockClear();
  navigationMock.router.replace.mockClear();
});

describe('UserSearch', () => {
  it('arama yalnız düğmeyle; ölçüt istekte, adres çubuğunda değil', async () => {
    const urls: string[] = [];
    server.use(
      getAdminSearchUsersMockHandler(({ request }) => {
        urls.push(request.url);
        return {
          items: [
            {
              user_id: OTHER,
              email: 'ada@example.com',
              first_name: 'Ada',
              last_name: 'Yılmaz',
              status: 'active',
              mfa_enabled: false,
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
    expect(new URL(urls[0]!).searchParams.get('q')).toBe('ada@example.com');
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(navigationMock.router.replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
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
    expect(screen.getByText('Kendi hesabında bu işlemler yapılamaz.')).toBeTruthy();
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
    expect(screen.getByText(/dört göz ister/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Hesabı askıya al' }));
    await u.type(screen.getByLabelText('Gerekçe'), 'Hesap ele geçirilmiş olabilir');
    await u.click(screen.getByRole('button', { name: 'Evet: Hesabı askıya al' }));
    expect(await screen.findByText(/Askıya alma için dört göz isteği açıldı/)).toBeTruthy();
    expect(bodies.bodies).toEqual([{ reason: 'Hesap ele geçirilmiş olabilir' }]);
    expect(screen.queryByRole('button', { name: 'Hesabı askıya al' })).toBeNull();
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('destek rolü yalnız oturumları kapatır; 204 → yapıldı, sayfa yenilenir', async () => {
    server.use(getAdminRevokeUserSessionsMockHandler());
    renderWithProviders(
      <UserAccountActions user={user()} me={ME} roles={['support']} reauth="totp" />,
    );
    expect(screen.queryByRole('button', { name: 'Hesabı askıya al' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'İki adımlı doğrulamayı sıfırla' })).toBeNull();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Bütün oturumlarını kapat' }));
    await u.type(screen.getByLabelText('Gerekçe'), 'Kullanıcı istedi');
    await u.click(screen.getByRole('button', { name: 'Evet: Bütün oturumlarını kapat' }));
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

  it('gerekçesiz okuma yok; gerekçe ASCII başlıkta gider, sonuç yalnız bellekte', async () => {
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
    await u.click(within(section).getByRole('button', { name: 'Profili oku' }));
    expect(await within(section).findByRole('alert')).toBeTruthy();
    expect(seen).toHaveLength(0);
    await u.type(within(section).getByLabelText('Erişim gerekçesi'), 'Şifre sıfırlama şikâyeti');
    await u.type(within(section).getByLabelText('Destek kaydı numarası'), 'DST-42');
    await u.click(within(section).getByRole('button', { name: 'Profili oku' }));
    expect(await within(section).findByText('Bilgisayar mühendisliği öğrencisi')).toBeTruthy();
    expect(seen[0]!.headers.get('X-Koro-Access-Reason')).toBe('Sifre sifirlama sikayeti');
    expect(seen[0]!.headers.get('X-Koro-Ticket-Ref')).toBe('DST-42');
    expect(window.location.search).toBe('');
  });

  it('rol ipucu: destek rıza ve teslim kayıtlarını gerekçeyle, pad rıza kaydını görmez', () => {
    renderWithProviders(<UserRecords userId={OTHER} roles={['platform_admin']} />);
    expect(screen.queryByRole('region', { name: 'Rıza ispatı' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Bildirim teslim kayıtları' })).toBeTruthy();
  });
});
