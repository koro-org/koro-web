// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminApprovePlatformRoleMockHandler,
  getAdminGrantPlatformRoleMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { PlatformRoleAssignmentDTO } from '@/lib/api/generated/model';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { GrantRoleForm } from './grant-role-form';
import { PlatformRoleListView } from './role-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const TARGET = '0190a000-0000-7000-8000-0000000000a3';

const assignment = (over: Partial<PlatformRoleAssignmentDTO> = {}): PlatformRoleAssignmentDTO => ({
  assignment_id: '0190a000-0000-7000-8000-0000000000r1',
  role: 'finance_admin',
  status: 'pending',
  reason: 'Finans ekibine katıldı',
  requested_at: '2026-10-26T08:00:00Z',
  requested_by: OTHER,
  user: { user_id: TARGET, first_name: 'Ada', last_name: 'Yılmaz' },
  ...over,
});

const render = (items: PlatformRoleAssignmentDTO[], canManage = true) =>
  renderWithProviders(
    <PlatformRoleListView
      params={{}}
      first={{ items }}
      me={ME}
      canManage={canManage}
      reauth="totp"
    />,
  );

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('PlatformRoleListView (dört göz)', () => {
  it('kendi açtığın isteğin onay düğmesi yok; kimin beklediği yazılır', () => {
    render([assignment({ requested_by: ME })]);
    const card = screen.getByRole('article');
    expect(within(card).queryByRole('button', { name: 'Onayla' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'İsteği geri çek' })).toBeTruthy();
    expect(within(card).getByText(/Bu isteği sen açtın/)).toBeTruthy();
  });

  it('başkasının isteğini yeniden doğrulamayla onaylarsın; liste yenilenir', async () => {
    const bodies = recorder();
    server.use(
      getAdminApprovePlatformRoleMockHandler(async (info) => {
        await bodies.record(info);
        return assignment({ status: 'active', approved_by: ME });
      }),
    );
    render([assignment()]);
    const card = screen.getByRole('article');
    expect(within(card).getByRole('link', { name: 'başka bir kullanıcı' })).toBeTruthy();
    const u = userEvent.setup();
    await u.click(within(card).getByRole('button', { name: 'Onayla' }));
    await u.type(within(card).getByLabelText('Doğrulama kodu'), '654321');
    await u.click(within(card).getByRole('button', { name: 'Onayla' }));
    expect(await screen.findByText('Finans yöneticisi rolü yürürlükte.')).toBeTruthy();
    expect(bodies.bodies).toEqual([{ reauth: { totp_code: '654321' } }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('geri alma isteğini açan bekler; kendi rolünde ve yönetim rolü yoksa düğme yok', () => {
    render([
      assignment({
        assignment_id: '0190a000-0000-7000-8000-0000000000r2',
        status: 'revoke_pending',
        revoke_requested_by: ME,
        revoke_requested_at: '2026-10-26T09:00:00Z',
      }),
      assignment({
        assignment_id: '0190a000-0000-7000-8000-0000000000r3',
        status: 'active',
        user: { user_id: ME, first_name: 'Ben' },
      }),
    ]);
    const [revoke, own] = screen.getAllByRole('article');
    expect(within(revoke!).queryByRole('button')).toBeNull();
    expect(within(revoke!).getByText(/Geri alma isteğini sen açtın/)).toBeTruthy();
    expect(within(own!).queryByRole('button')).toBeNull();
  });

  it('DPO listeyi görür ama düğme görmez', () => {
    render([assignment()], false);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('GrantRoleForm', () => {
  it('ayrıcalıklı rol ikinci onay ister; gövde rol + gerekçe + kanıt + kişi', async () => {
    const bodies = recorder();
    server.use(
      getAdminGrantPlatformRoleMockHandler(async (info) => {
        await bodies.record(info);
        return assignment({ requested_by: ME });
      }),
    );
    renderWithProviders(<GrantRoleForm userId={TARGET} reauth="totp" current={['moderator']} />);
    const select = screen.getByLabelText('Rol');
    expect(within(select).queryByRole('option', { name: 'Moderatör' })).toBeNull();
    expect(
      within(select).getByRole('option', { name: 'Finans yöneticisi (ikinci onay gerekir)' }),
    ).toBeTruthy();
    const u = userEvent.setup();
    await u.selectOptions(select, 'finance_admin');
    await u.type(screen.getByLabelText('Gerekçe'), 'Finans ekibine katıldı');
    await u.type(screen.getByLabelText('Doğrulama kodu'), '111222');
    await u.click(screen.getByRole('button', { name: 'Rolü ver' }));
    expect(
      await screen.findByText(
        'Finans yöneticisi rolü için istek açıldı; başka bir platform yöneticisinin onayı bekleniyor.',
      ),
    ).toBeTruthy();
    expect(bodies.bodies).toEqual([
      {
        role: 'finance_admin',
        reason: 'Finans ekibine katıldı',
        reauth: { totp_code: '111222' },
        user_id: TARGET,
      },
    ]);
  });
});
