// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getAdminDecideClubClaimMockHandler,
  getAdminGetClubClaimMockHandler,
  getAdminListClubClaimsMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import type { AdminClubClaimDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { navigationMock } from '@/test/navigation-mock';
import { recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ClubClaimList } from './club-claims';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

const claim = (over: Partial<AdminClubClaimDTO> = {}): AdminClubClaimDTO => ({
  claim_id: '0190a000-0000-7000-8000-0000000000k1',
  status: 'pending',
  club: {
    club_id: '0190a000-0000-7000-8000-0000000000c1',
    name: 'Satranç Kulübü',
    university_id: '0190a000-0000-7000-8000-0000000000d1',
    claim_status: 'unclaimed',
    membership_private: false,
  },
  claimant: { user_id: 'u1', first_name: 'Deniz', last_name: 'Yılmaz' },
  role_in_club: 'Başkan',
  evidence_text: 'Kulüp tüzüğü ekte.',
  evidence_file_id: '0190a000-0000-7000-8000-0000000000e1',
  evidence_state: 'none',
  created_at: '2026-10-22T10:00:00Z',
  ...over,
});

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  vi.mocked(hardNavigate).mockReset();
});

describe('ClubClaimList', () => {
  it('bekleyen talebi onaylar; not ayrı alanda, sayfa yenilenir', async () => {
    const bodies = recorder();
    server.use(
      getAdminDecideClubClaimMockHandler(async (info) => {
        await bodies.record(info);
        return claim({ status: 'approved' });
      }),
    );
    renderWithProviders(<ClubClaimList first={{ items: [claim()] }} />);
    const card = screen.getByRole('article', { name: 'Satranç Kulübü' });
    expect(within(card).getByText('Deniz Yılmaz')).toBeTruthy();
    expect(within(card).getByText('Kulüp tüzüğü ekte.')).toBeTruthy();
    const user = userEvent.setup();
    await user.click(within(card).getByRole('radio', { name: 'Onayla' }));
    await user.type(within(card).getByLabelText('Karar notu'), 'Tüzük uygun');
    await user.click(within(card).getByRole('button', { name: 'Kararı kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(bodies.bodies).toEqual([{ decision: 'approved', decision_note: 'Tüzük uygun' }]);
    expect(screen.getByText('Satranç Kulübü için talep onaylandı.')).toBeTruthy();
  });

  it('kanıt dosyası yalnız tıklanınca, önbelleksiz okunup açılır', async () => {
    server.use(
      getAdminGetClubClaimMockHandler(
        claim({
          evidence_state: 'available',
          evidence: {
            url: 'https://s3.koro.example/e.pdf?sig=x',
            expires_at: '2026-10-26T10:05:00Z',
          },
        }),
      ),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<ClubClaimList first={{ items: [claim()] }} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kanıt dosyasını indir' }));
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('https://s3.koro.example/e.pdf?sig=x'),
    );
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('taranmamış kanıt açılmaz, nedeni duyurulur; kararı verilmiş talepte form yok', async () => {
    server.use(getAdminGetClubClaimMockHandler(claim({ evidence_state: 'not_clean' })));
    renderWithProviders(
      <ClubClaimList
        status="approved"
        first={{
          items: [
            claim({
              status: 'approved',
              reviewed_at: '2026-10-23T10:00:00Z',
              decision_note: 'Tamam',
            }),
          ],
        }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Kararı kaydet' })).toBeNull();
    expect(screen.getByText('Tamam')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kanıt dosyasını indir' }));
    expect(await screen.findByText(/virüs taramasından henüz geçmedi/)).toBeTruthy();
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('kanıt dosyası olmayan talepte indirme düğmesi yok; İngilizce', () => {
    renderWithProviders(
      <ClubClaimList first={{ items: [claim({ evidence_file_id: undefined })] }} />,
      { locale: 'en' },
    );
    expect(screen.queryByRole('button', { name: 'Download the evidence file' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Approve' })).toBeTruthy();
  });

  it('üniversite panelinin kuyruğu: devam sayfası da yalnız o üniversitenin (university_org_id)', async () => {
    const UNI_ORG = '0190a000-0000-7000-8000-0000000000f1';
    const urls: URL[] = [];
    server.use(
      getAdminListClubClaimsMockHandler(({ request }) => {
        urls.push(new URL(request.url));
        return { items: [claim({ claim_id: '0190a000-0000-7000-8000-0000000000k2' })] };
      }),
    );
    renderWithProviders(
      <ClubClaimList
        status="pending"
        universityOrgId={UNI_ORG}
        first={{ items: [claim()], next_cursor: 'c2' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    await vi.waitFor(() => expect(urls).toHaveLength(1));
    expect(urls[0]!.searchParams.get('university_org_id')).toBe(UNI_ORG);
    expect(urls[0]!.searchParams.get('status')).toBe('pending');
    expect(urls[0]!.searchParams.get('cursor')).toBe('c2');
  });

  describe('yönetim paneli: form yalnız platformun karar vereceği talepte (BE-184 `approver`)', () => {
    const SUBMIT = 'Kararı kaydet';
    const REP_NOTE = /Bu talebe üniversite temsilcisi karar verir/;

    it('temsilcinin talebinde platform yöneticisi formu görmez, kendi talebinde görür', () => {
      renderWithProviders(
        <ClubClaimList
          viewer={{ platform: true, canDecide: true }}
          first={{
            items: [
              claim({ approver: 'university_rep' }),
              claim({
                claim_id: '0190a000-0000-7000-8000-0000000000k2',
                club: { ...claim().club, name: 'Hassas Kulüp' },
                approver: 'platform_admin',
              }),
            ],
          }}
        />,
      );
      const rep = within(screen.getByRole('article', { name: 'Satranç Kulübü' }));
      expect(rep.queryByRole('button', { name: SUBMIT })).toBeNull();
      expect(rep.getByText(REP_NOTE)).toBeTruthy();
      expect(rep.getByText('Üniversite temsilcisi')).toBeTruthy();
      const own = within(screen.getByRole('article', { name: 'Hassas Kulüp' }));
      expect(own.getByRole('button', { name: SUBMIT })).toBeTruthy();
      expect(own.queryByText(REP_NOTE)).toBeNull();
      expect(own.getByText('Platform yöneticisi')).toBeTruthy();
    });

    it('destek rolü karar veremez: platformun talebinde de form yok', () => {
      renderWithProviders(
        <ClubClaimList
          viewer={{ platform: true, canDecide: false }}
          first={{ items: [claim({ approver: 'platform_admin' })] }}
        />,
      );
      expect(screen.queryByRole('button', { name: SUBMIT })).toBeNull();
    });

    it('kararı verilmiş temsilci talebinde not yazılmaz', () => {
      renderWithProviders(
        <ClubClaimList
          viewer={{ platform: true, canDecide: true }}
          first={{ items: [claim({ status: 'approved', approver: 'university_rep' })] }}
        />,
      );
      expect(screen.queryByText(REP_NOTE)).toBeNull();
      expect(screen.queryByRole('button', { name: SUBMIT })).toBeNull();
    });

    it('temsilci görünümünde alan yok: form görünür, onaylayıcı satırı yazılmaz', () => {
      renderWithProviders(<ClubClaimList first={{ items: [claim()] }} />);
      expect(screen.getByRole('button', { name: SUBMIT })).toBeTruthy();
      expect(screen.queryByText('Karar veren')).toBeNull();
    });
  });
});
