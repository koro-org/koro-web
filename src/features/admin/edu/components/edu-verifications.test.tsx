// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminDecideEduVerificationMockHandler,
  getAdminGetEduDocumentMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import type { AdminEduVerificationDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { EduVerificationList } from './edu-verifications';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const UNI = '0190a000-0000-7000-8000-0000000000d1';

const verification = (over: Partial<AdminEduVerificationDTO> = {}): AdminEduVerificationDTO => ({
  verification_id: '0190a000-0000-7000-8000-0000000000v1',
  method: 'document',
  status: 'pending',
  created_at: '2026-10-20T10:00:00Z',
  user: { id: '0190a000-0000-7000-8000-0000000000u1', first_name: 'Deniz', last_name: 'Kaya' },
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('EduVerificationList', () => {
  it('onay üniversite ister; seçilince karar gönderilir', async () => {
    const bodies = recorder();
    server.use(
      getAdminDecideEduVerificationMockHandler(async (info) => {
        await bodies.record(info);
        return verification({ status: 'verified' });
      }),
    );
    renderWithProviders(
      <EduVerificationList
        first={{ items: [verification()] }}
        universities={[{ value: UNI, label: 'Örnek Üniversitesi' }]}
        canReview
      />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('radio', { name: 'Onayla' }));
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(bodies.bodies).toEqual([]);
    await u.selectOptions(screen.getByLabelText('Üniversite'), UNI);
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect(await screen.findByText('Öğrenci doğrulandı.')).toBeTruthy();
    expect(bodies.bodies).toEqual([{ decision: 'verified', university_id: UNI }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('başvuranın doğum tarihi yoksa (409, BE-202) yöneticiye özgü ileti; sayfa yenilenmez', async () => {
    server.use(
      problem(
        'post',
        `/api/v1/admin/edu-verifications/${verification().verification_id}/decision`,
        {
          code: 'identity.birth_date_missing',
          status: 409,
        },
      ),
    );
    renderWithProviders(
      <EduVerificationList
        first={{ items: [verification()] }}
        universities={[{ value: UNI, label: 'Örnek Üniversitesi' }]}
        canReview
      />,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole('radio', { name: 'Onayla' }));
    await u.selectOptions(screen.getByLabelText('Üniversite'), UNI);
    await u.click(screen.getByRole('button', { name: 'Kararı kaydet' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'öğrenci ekleyince onaylayabilirsin',
    );
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });

  it('belge yalnız tıklanınca önbelleksiz açılır; inceleme rolü yoksa form yok', async () => {
    server.use(
      getAdminGetEduDocumentMockHandler({
        url: 'https://s3.koro.example/doc.pdf?sig=x',
        expires_at: '2026-10-26T10:05:00Z',
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(
      <EduVerificationList
        first={{ items: [verification()] }}
        universities={[]}
        canReview={false}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Kararı kaydet' })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Belgeyi aç' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/doc.pdf?sig=x'),
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });
});
