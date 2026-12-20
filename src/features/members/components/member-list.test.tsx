// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getApproveJoinRequestMockHandler,
  getChangeOrgMemberRoleMockHandler,
  getRemoveOrgMemberMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import type { MemberDTO } from '@/lib/api/generated/model';
import { MEMBERSHIPS_PATH } from '@/lib/routes';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { MemberListView } from './member-list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const member = (over: Partial<MemberDTO>): MemberDTO => ({
  membership_id: '0190a000-0000-7000-8000-0000000000a1',
  role: 'member',
  status: 'active',
  joined_at: '2026-09-01T10:00:00Z',
  user: { user_id: 'u1', first_name: 'Deniz', last_name: 'Yılmaz' },
  ...over,
});

const pending = member({
  membership_id: '0190a000-0000-7000-8000-0000000000a2',
  status: 'pending',
  requested_at: '2026-10-20T10:00:00Z',
  joined_at: undefined,
  user: { user_id: 'u2', first_name: 'Ece', last_name: 'Kaya' },
});
const active = member({ membership_id: '0190a000-0000-7000-8000-0000000000a1' });
const CLUB_ADMIN = { role: 'club_admin', platformAdmin: false };

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('MemberListView', () => {
  it('katılma talebini onaylar; sayfa sunucuda yenilenir', async () => {
    const approved: string[] = [];
    server.use(
      getApproveJoinRequestMockHandler(({ params }) => {
        approved.push(String(params.membershipId));
        return { ...pending, status: 'active' };
      }),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [pending] }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Onayla' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(approved).toEqual([pending.membership_id]);
  });

  it('rol değişikliği ve çıkarma onay ister; gövde yalnız rol', async () => {
    const roles = recorder();
    let removed = 0;
    server.use(
      getChangeOrgMemberRoleMockHandler(async (info) => {
        await roles.record(info);
        return { ...active, role: 'club_admin' };
      }),
      getRemoveOrgMemberMockHandler(() => void removed++),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [active] }}
      />,
    );
    const user = userEvent.setup();
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(
      within(row).getByRole('link', { name: 'Deniz Yılmaz: üye kartı' }).getAttribute('href'),
    ).toBe(`/kulup/${ORG}/uyeler/${active.membership_id}`);
    await user.click(within(row).getByRole('button', { name: 'Kulüp yöneticisi yap' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Kulüp yöneticisi yap' }));
    await vi.waitFor(() => expect(roles.bodies).toEqual([{ role: 'club_admin' }]));
    expect(within(row).queryByRole('button', { name: 'Üye yap' })).toBeNull();

    await user.click(within(row).getByRole('button', { name: 'Üyelikten çıkar' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Üyelikten çıkar' }));
    await vi.waitFor(() => expect(removed).toBe(1));
  });

  it('devamı istemcide, süzgeçle (imleç URL’ye girmez)', async () => {
    const urls: string[] = [];
    server.use(
      http.get('*/api/v1/orgs/:orgId/members', ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({ items: [pending] });
      }),
    );
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{ status: 'pending' }}
        first={{ items: [active], next_cursor: 'c2' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('article', { name: 'Ece Kaya' })).toBeTruthy();
    const url = new URL(urls[0]!);
    expect(url.searchParams.get('cursor')).toBe('c2');
    expect(url.searchParams.get('status')).toBe('pending');
  });

  it('boş liste', () => {
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="club"
        actor={CLUB_ADMIN}
        filter={{}}
        first={{ items: [] }}
      />,
    );
    expect(screen.getByText('Bu süzgeçte kimse yok.')).toBeTruthy();
  });

  it('şirkette üye kartı bağlantısı yok; sahip satırında rol/çıkar düğmesi yok', () => {
    const owner = member({
      membership_id: '0190a000-0000-7000-8000-0000000000a3',
      role: 'company_owner',
      user: { user_id: 'u3', first_name: 'Can', last_name: 'Ak' },
    });
    const recruiter = member({ role: 'recruiter' });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="company"
        actor={{ role: 'company_admin', platformAdmin: false }}
        filter={{}}
        first={{ items: [owner, recruiter] }}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    const ownerRow = screen.getByRole('article', { name: 'Can Ak' });
    expect(within(ownerRow).queryByRole('button')).toBeNull();
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(within(row).getByRole('button', { name: 'Şirket yöneticisi yap' })).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Üyelikten çıkar' })).toBeTruthy();
  });

  it('tek temsilciye çıkarma yerine kendi üyeliklerini ve ayrılma sonucunu gösterir', () => {
    const self = member({ role: 'university_rep' });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', userId: self.user.user_id, platformAdmin: true }}
        filter={{}}
        first={{ items: [self] }}
      />,
    );
    const row = within(screen.getByRole('article', { name: 'Deniz Yılmaz Sen' }));
    expect(row.getByText(/yetkilerini kaybedersin ve tüm oturumların kapanır/)).toBeTruthy();
    expect(row.queryByRole('button')).toBeNull();
    expect(row.getByRole('link', { name: 'Üyeliklerimi gör' }).getAttribute('href')).toBe(
      MEMBERSHIPS_PATH,
    );
  });

  it('aynı adlı iki temsilciden yalnız eşleşen hesapta kendi görevi görünür', () => {
    const self = member({ role: 'university_rep' });
    const other = member({
      role: 'university_rep',
      membership_id: pending.membership_id,
      user: { ...self.user, user_id: 'u2' },
    });
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', platformAdmin: false, userId: self.user.user_id }}
        filter={{ role: 'university_rep' }}
        first={{ items: [other, self], next_cursor: 'c1' }}
      />,
    );
    const otherRow = within(screen.getByRole('article', { name: 'Deniz Yılmaz' }));
    expect(otherRow.getByRole('button', { name: 'Üyelikten çıkar' })).toBeTruthy();
    expect(otherRow.queryByText('Sen')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Üyeliklerimi gör' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Üyelikten çıkar' })).toHaveLength(1);
  });

  it('üniversitede temsilci çıkarır ama rol değiştirmez; kariyer personeli ikisini de görmez', () => {
    const staff = member({ role: 'career_staff' });
    const { unmount } = renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'university_rep', platformAdmin: false }}
        filter={{}}
        first={{ items: [staff] }}
      />,
    );
    const row = screen.getByRole('article', { name: 'Deniz Yılmaz' });
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Üyelikten çıkar']);
    expect(within(row).queryByRole('link')).toBeNull();
    unmount();
    renderWithProviders(
      <MemberListView
        orgId={ORG}
        kind="university"
        actor={{ role: 'career_staff', platformAdmin: false }}
        filter={{}}
        first={{ items: [staff] }}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
