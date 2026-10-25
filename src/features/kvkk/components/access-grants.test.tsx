// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getBlockCompanyMockHandler,
  getUnblockCompanyMockHandler,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import {
  getRevokeMyAccessGrantMockHandler,
  getUnshareMyAccessGrantContactMockHandler,
} from '@/lib/api/generated/endpoints/students/students.msw';
import type { StudentAccessGrantDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { AccessGrants, CompanyBlocks } from './access-grants';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

beforeEach(() => navigationMock.router.refresh.mockReset());

const grant = (over: Partial<StudentAccessGrantDTO> = {}): StudentAccessGrantDTO => ({
  grant_id: '0190a000-0000-7000-8000-000000000601',
  company: { org_id: '0190a000-0000-7000-8000-000000000701', name: 'Örnek Yazılım' },
  status: 'active',
  source: 'contact_request',
  granted_at: '2026-09-01T09:00:00Z',
  contact_shared_at: '2026-09-01T09:00:00Z',
  ...over,
});

describe('AccessGrants', () => {
  it('geri çekme: isteğe bağlı not (şirkete gösterilmez) ile', async () => {
    const calls = recorder();
    server.use(getRevokeMyAccessGrantMockHandler((info) => calls.record(info)));
    renderWithProviders(<AccessGrants first={{ items: [grant()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Erişimi geri çek' }));
    await user.type(screen.getByLabelText('Not'), 'Artık ilgilenmiyorum');
    const form = screen.getByText(/artık göremeyecek/).closest('form')!;
    await user.click(within(form).getByRole('button', { name: 'Erişimi geri çek' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(calls.bodies).toEqual([{ reason: 'Artık ilgilenmiyorum' }]);
  });

  it('e-posta paylaşımını kaldırma onaylıdır; askıdaki erişim için devam ettir düğmesi', async () => {
    let unshared = 0;
    server.use(getUnshareMyAccessGrantContactMockHandler(() => void (unshared += 1)));
    renderWithProviders(
      <AccessGrants
        first={{
          items: [
            grant(),
            grant({
              grant_id: '0190a000-0000-7000-8000-000000000602',
              status: 'suspended',
              contact_shared_at: undefined,
              suspended_at: '2026-10-01T00:00:00Z',
              resumable_until: '2026-12-01T00:00:00Z',
            }),
          ],
        }}
      />,
    );
    const user = userEvent.setup();
    const [active, suspended] = screen.getAllByRole('article');
    expect(within(active!).queryByRole('button', { name: 'Erişimi devam ettir' })).toBeNull();
    expect(within(suspended!).getByRole('button', { name: 'Erişimi devam ettir' })).toBeTruthy();
    expect(
      within(suspended!).queryByRole('button', { name: 'E-posta paylaşımını kaldır' }),
    ).toBeNull();
    await user.click(within(active!).getByRole('button', { name: 'E-posta paylaşımını kaldır' }));
    await user.click(
      within(active!).getByRole('button', { name: 'Evet: E-posta paylaşımını kaldır' }),
    );
    await waitFor(() => expect(unshared).toBe(1));
  });

  it('devam ettirme penceresi geçtiyse Go’nun iletisi', async () => {
    server.use(
      problem('post', '/api/v1/me/access-grants/:id/resume', {
        code: 'students.resume_window_expired',
        status: 409,
      }),
    );
    renderWithProviders(<AccessGrants first={{ items: [grant({ status: 'suspended' })] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Erişimi devam ettir' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Erişimi devam ettir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('devam ettirilemez');
  });

  it('şirketi engelleme (onaylı)', async () => {
    const blocked: string[] = [];
    server.use(getBlockCompanyMockHandler(({ params }) => void blocked.push(String(params.orgId))));
    renderWithProviders(<AccessGrants first={{ items: [grant()] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Şirketi engelle' }));
    await user.click(screen.getByRole('button', { name: 'Evet: Şirketi engelle' }));
    await waitFor(() => expect(blocked).toEqual(['0190a000-0000-7000-8000-000000000701']));
  });
});

describe('CompanyBlocks', () => {
  it('engeli kaldırır; şirket sayfasına bağlantı', async () => {
    const unblocked: string[] = [];
    server.use(
      getUnblockCompanyMockHandler(({ params }) => void unblocked.push(String(params.orgId))),
    );
    renderWithProviders(
      <CompanyBlocks
        first={{
          items: [
            {
              org_id: '0190a000-0000-7000-8000-000000000701',
              kind: 'company',
              name: 'Örnek Yazılım',
              slug: 'ornek-yazilim',
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Örnek Yazılım' }).getAttribute('href')).toBe(
      '/sirketler/ornek-yazilim',
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Engeli kaldır' }));
    await waitFor(() => expect(unblocked).toEqual(['0190a000-0000-7000-8000-000000000701']));
  });
});
