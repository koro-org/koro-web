// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getLeaveMyMembershipMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { MeActionButton } from './me-action-button';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ID = '0192f0a4-4444-7000-8000-000000000004';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('MeActionButton', () => {
  it('onaylı eylem: soru → vazgeç (istek yok, odak düğmeye) → evet (istek + sayfa yenilenir)', async () => {
    let calls = 0;
    server.use(getLeaveMyMembershipMockHandler(() => void calls++));
    const user = userEvent.setup();
    renderWithProviders(
      <MeActionButton
        action={{ kind: 'leaveMembership', membershipId: ID }}
        label="Üyelikten ayrıl"
        confirm="Ayrılmak istediğine emin misin?"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Üyelikten ayrıl' }));
    expect(screen.getByRole('group', { name: 'Ayrılmak istediğine emin misin?' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Üyelikten ayrıl' }));
    expect(calls).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Üyelikten ayrıl' }));
    const yes = screen.getByRole('button', { name: 'Evet: Üyelikten ayrıl' });
    expect(document.activeElement).toBe(yes);
    await user.click(yes);
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1));
    expect(calls).toBe(1);
  });

  it('Go hatası çevrilir, sayfa yenilenmez', async () => {
    server.use(
      problem('post', `/api/v1/me/memberships/${ID}/leave`, {
        status: 409,
        code: 'orgs.last_admin',
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <MeActionButton action={{ kind: 'leaveMembership', membershipId: ID }} label="Ayrıl" />,
    );
    await user.click(screen.getByRole('button', { name: 'Ayrıl' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Son yönetici/);
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});
