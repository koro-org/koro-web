// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCreateOrgInvitationMockHandler,
  getRevokeOrgInvitationMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { navigationMock } from '@/test/navigation-mock';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { InvitationForm, InvitationListView } from './invitations';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';
const INV = '0190a000-0000-7000-8000-00000000d001';

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('davetler', () => {
  it('kulüpte yalnız üye/kulüp yöneticisi rolü sunulur; davet gövdesi ve Idempotency-Key', async () => {
    const created = recorder();
    const keys: (string | null)[] = [];
    server.use(
      getCreateOrgInvitationMockHandler(async (info) => {
        await created.record(info);
        keys.push(info.request.headers.get('idempotency-key'));
        return {
          invitation_id: INV,
          email: 'ece@ogr.edu.tr',
          role: 'club_admin',
          created_at: '2026-10-26T10:00:00Z',
          expires_at: '2026-11-02T10:00:00Z',
        };
      }),
    );
    renderWithProviders(<InvitationForm orgId={ORG} kind="club" />);
    const user = userEvent.setup();
    const role = screen.getByLabelText('Rol') as HTMLSelectElement;
    expect(Array.from(role.options).map((o) => o.value)).toEqual(['member', 'club_admin']);
    await user.type(screen.getByLabelText('E-posta adresi'), 'ece@ogr.edu.tr');
    await user.selectOptions(role, 'club_admin');
    await user.click(screen.getByRole('button', { name: 'Davet gönder' }));
    expect(await screen.findByText('Davet gönderildi.')).toBeTruthy();
    expect(created.bodies).toEqual([{ email: 'ece@ogr.edu.tr', role: 'club_admin' }]);
    expect(keys[0]).toBeTruthy();
    expect((screen.getByLabelText('E-posta adresi') as HTMLInputElement).value).toBe('');
  });

  it('açık davet çevrili hata: aynı adrese açık davet', async () => {
    server.use(
      problem('post', '/api/v1/orgs/:orgId/invitations', {
        status: 409,
        code: 'orgs.invitation_exists',
      }),
    );
    renderWithProviders(<InvitationForm orgId={ORG} kind="club" />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('E-posta adresi'), 'ece@ogr.edu.tr');
    await user.click(screen.getByRole('button', { name: 'Davet gönder' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/açık bir davet zaten var/);
  });

  it('daveti onayla geri alır', async () => {
    const revoked: string[] = [];
    server.use(
      getRevokeOrgInvitationMockHandler(
        ({ params }) => void revoked.push(String(params.invitationId)),
      ),
    );
    renderWithProviders(
      <InvitationListView
        orgId={ORG}
        first={{
          items: [
            {
              invitation_id: INV,
              email: 'ece@ogr.edu.tr',
              role: 'member',
              created_at: '2026-10-26T10:00:00Z',
              expires_at: '2026-11-02T10:00:00Z',
            },
          ],
        }}
      />,
    );
    expect(screen.getByText(/gönderildi: 26 Eki 2026/)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Daveti geri al' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Daveti geri al' }));
    await vi.waitFor(() => expect(revoked).toEqual([INV]));
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });
});
