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
      <MemberListView orgId={ORG} kind="club" filter={{}} first={{ items: [pending] }} />,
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
      <MemberListView orgId={ORG} kind="club" filter={{}} first={{ items: [active] }} />,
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
      <MemberListView orgId={ORG} kind="club" filter={{}} first={{ items: [] }} />,
    );
    expect(screen.getByText('Bu süzgeçte kimse yok.')).toBeTruthy();
  });
});
