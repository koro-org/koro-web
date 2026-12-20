// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  getFollowOrgMockHandler,
  getListMyOrgRelationsMockHandler,
  getMuteOrgMockHandler,
  getUnfollowOrgMockHandler,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getJoinClubMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { OrgActionButtons } from './org-action-buttons';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0192f0a4-1111-7000-8000-000000000001';

describe('OrgActionButtons', () => {
  it('takip et → takibi bırak; durum duyurulur, istekler idempotent uçlara', async () => {
    const calls: string[] = [];
    server.use(
      getFollowOrgMockHandler(
        ({ request }) => void calls.push(`${request.method} ${new URL(request.url).pathname}`),
      ),
      getUnfollowOrgMockHandler(
        ({ request }) => void calls.push(`${request.method} ${new URL(request.url).pathname}`),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<OrgActionButtons orgId={ORG} joinable={false} />);
    expect(screen.queryByRole('button', { name: 'Kulübe katıl' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Takip et' }));
    expect(await screen.findByText('Takip ediyorsun.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Takibi bırak' }));
    expect(await screen.findByText('Takibi bıraktın.')).toBeTruthy();
    expect(calls).toEqual([`PUT /api/v1/me/follows/${ORG}`, `DELETE /api/v1/me/follows/${ORG}`]);
  });

  it('kulübe katıl: onaylı kulüpte "onay bekliyor"; zaten üyeyse Go iletisi', async () => {
    server.use(getJoinClubMockHandler({ membership_id: 'm1', status: 'pending' }));
    const user = userEvent.setup();
    renderWithProviders(<OrgActionButtons orgId={ORG} joinable />);
    await user.click(screen.getByRole('button', { name: 'Kulübe katıl' }));
    expect(await screen.findByText(/kulüp yönetimi onaylayınca üye olursun/)).toBeTruthy();
  });

  it('hata role=alert ile; düğme yerinde kalır', async () => {
    server.use(
      problem('post', `/api/v1/clubs/${ORG}/join-requests`, {
        status: 409,
        code: 'orgs.already_member',
      }),
      getMuteOrgMockHandler(),
    );
    const user = userEvent.setup();
    renderWithProviders(<OrgActionButtons orgId={ORG} joinable />);
    await user.click(screen.getByRole('button', { name: 'Kulübe katıl' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Zaten üyesin/);
    expect(screen.getByRole('button', { name: 'Kulübe katıl' })).toBeTruthy();
  });

  it('başlangıç durumu okurun ilişkisinden: takipte, sessizde, üyelik bekliyor (BE-122)', async () => {
    const calls: string[] = [];
    server.use(
      getUnfollowOrgMockHandler(
        ({ request }) => void calls.push(`${request.method} ${new URL(request.url).pathname}`),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <OrgActionButtons
        orgId={ORG}
        joinable
        initial={{ following: true, muted: true, membership: 'pending' }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Kulübe katıl' })).toBeNull();
    expect(screen.getByText(/onayını bekliyor/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Takibi bırak' }));
    expect(await screen.findByText('Takibi bıraktın.')).toBeTruthy();
    expect(calls).toEqual([`DELETE /api/v1/me/follows/${ORG}`]);
  });

  it('aktif üyede katıl düğmesi yok; liste kartında yalnız takip (şikâyet org sayfasında, WEB-035)', () => {
    const { unmount } = renderWithProviders(
      <OrgActionButtons
        orgId={ORG}
        joinable
        initial={{ following: false, muted: false, membership: 'active' }}
      />,
    );
    expect(screen.getByText('Bu kulübün üyesisin.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kuruluşu şikâyet et' })).toBeTruthy();
    unmount();
    renderWithProviders(<OrgActionButtons orgId={ORG} joinable={false} followOnly />);
    expect(screen.getByRole('button', { name: 'Takip et' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sessize al' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kuruluşu şikâyet et' })).toBeNull();
  });

  describe('WEB-178 E9: düğmeler aynı ilişkiyi paylaşır', () => {
    it('hemen etkin üyelikten sonra ilişki sunucudan okunur; takip düğmesi “Takip et” önermez', async () => {
      const reads: string[] = [];
      server.use(
        getJoinClubMockHandler({ membership_id: 'm1', status: 'active' }),
        getListMyOrgRelationsMockHandler(({ request }) => {
          reads.push(new URL(request.url).searchParams.getAll('org_id').join(','));
          return {
            items: [{ org_id: ORG, following: true, muted: false, membership_status: 'active' }],
          };
        }),
      );
      const user = userEvent.setup();
      renderWithProviders(<OrgActionButtons orgId={ORG} joinable layout="header" name="Robotik" />);
      expect(screen.getByRole('button', { name: 'Takip et' })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Kulübe katıl' }));
      expect(await screen.findByText('Artık bu kulübün üyesisin.')).toBeTruthy();
      expect(await screen.findByRole('button', { name: 'Takip ediliyor' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Takip et' })).toBeNull();
      expect(reads).toEqual([ORG]);
    });

    it('ilişki okunamazsa üyelikten takip varsayılmaz, düğmeler olduğu gibi kalır', async () => {
      server.use(
        getJoinClubMockHandler({ membership_id: 'm1', status: 'active' }),
        problem('get', '/api/v1/me/org-relations', { status: 500, code: 'internal' }),
      );
      const user = userEvent.setup();
      renderWithProviders(<OrgActionButtons orgId={ORG} joinable />);
      await user.click(screen.getByRole('button', { name: 'Kulübe katıl' }));
      expect(await screen.findByText('Artık bu kulübün üyesisin.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Takip et' })).toBeTruthy();
    });

    it('onay bekleyen istek takibi değiştirmez; ilişki okunmaz', async () => {
      const reads: string[] = [];
      server.use(
        getJoinClubMockHandler({ membership_id: 'm1', status: 'pending' }),
        getListMyOrgRelationsMockHandler(() => {
          reads.push('read');
          return { items: [] };
        }),
      );
      const user = userEvent.setup();
      renderWithProviders(<OrgActionButtons orgId={ORG} joinable />);
      await user.click(screen.getByRole('button', { name: 'Kulübe katıl' }));
      expect(await screen.findByText(/onaylayınca üye olursun/)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Takip et' })).toBeTruthy();
      expect(reads).toEqual([]);
    });
  });
});
